import { DurableObject } from 'cloudflare:workers';
import type { ChatMessage, ChatOverview, Conversation, VisitorChat } from '../src/lib/chat';
import { sendToDiscord } from './discord';
import type { Env } from './env';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SOCKETS = 200;
const ADMIN = 'admin';

/**
 * The direct chat between visitors and the admin. Everything is kept in the object's own SQLite,
 * so the chat needs no tables in D1. The sockets only announce changes; messages are sent over HTTP,
 * where the rate limits are. Idle sockets hibernate, as in LiveRoom.
 */
export class ChatRoom extends DurableObject<Env> {
  private sql: SqlStorage;
  /** The last Discord message of each conversation that is still being sent */
  private sending = new Map<string, Promise<void>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS opens (day INTEGER PRIMARY KEY, count INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        token TEXT NOT NULL UNIQUE,
        name TEXT,
        created_at INTEGER NOT NULL,
        unread_admin INTEGER NOT NULL DEFAULT 0,
        unread_visitor INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation TEXT NOT NULL,
        from_admin INTEGER NOT NULL,
        text TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation, id);
    `);
    if (!this.sql.exec("SELECT 1 FROM pragma_table_info('conversations') WHERE name = 'thread'").toArray().length) {
      this.sql.exec('ALTER TABLE conversations ADD COLUMN thread TEXT');
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** On until the admin turns it off. */
  private enabled(): boolean {
    return this.sql.exec<{ value: number }>("SELECT value FROM settings WHERE key = 'enabled'").toArray()[0]?.value !== 0;
  }

  private find(token: string | undefined) {
    if (!token) return undefined;
    return this.sql.exec<{ id: string; unread_visitor: number }>('SELECT id, unread_visitor FROM conversations WHERE token = ?', token).toArray()[0];
  }

  /** The latest messages, oldest first. */
  private messages(conversation: string): ChatMessage[] {
    return this.sql.exec<ChatMessage & Record<string, SqlStorageValue>>(
      'SELECT id, from_admin, text, created_at FROM messages WHERE conversation = ? ORDER BY id DESC LIMIT 300', conversation).toArray().reverse();
  }

  private add(conversation: string, fromAdmin: boolean, text: string) {
    this.sql.exec('INSERT INTO messages (conversation, from_admin, text, created_at) VALUES (?, ?, ?, ?)', conversation, fromAdmin ? 1 : 0, text, Date.now());
    const unread = fromAdmin ? 'unread_visitor' : 'unread_admin';
    this.sql.exec(`UPDATE conversations SET ${unread} = ${unread} + 1 WHERE id = ?`, conversation);
    this.announce(conversation);
  }

  // ---- Visitors ----
  visitor(token?: string): VisitorChat {
    const enabled = this.enabled();
    const chat = enabled ? this.find(token) : undefined;
    return { enabled, started: !!chat, unread: chat?.unread_visitor ?? 0, messages: chat ? this.messages(chat.id) : [] };
  }

  send(token: string, name: string | null, text: string): boolean {
    if (!this.enabled()) return false;
    let id = this.find(token)?.id;
    if (!id) {
      id = crypto.randomUUID();
      this.sql.exec('INSERT INTO conversations (id, token, name, created_at) VALUES (?, ?, ?, ?)', id, token, name, Date.now());
    }
    this.add(id, false, text);
    return true;
  }

  /** Sends a visitor's message to Discord, one at a time per conversation, so that they stay in order and share one thread. */
  async notify(token: string, text: string) {
    const id = this.find(token)?.id;
    if (!id) return;
    const task = (this.sending.get(id) ?? Promise.resolve()).then(async () => {
      const chat = this.sql.exec<{ id: string; name: string | null; thread: string | null }>('SELECT id, name, thread FROM conversations WHERE id = ?', id).toArray()[0];
      if (!chat) return;
      const error = await sendToDiscord(this.env, chat, text, (thread) => {
        this.sql.exec('UPDATE conversations SET thread = ? WHERE id = ?', thread, id);
      });
      if (error) console.error(error);
    }).catch((error) => console.error('Discord message failed', error));
    this.sending.set(id, task);
    await task;
    if (this.sending.get(id) === task) this.sending.delete(id);
  }

  threadOf(id: string): string | null {
    return this.sql.exec<{ thread: string | null }>('SELECT thread FROM conversations WHERE id = ?', id).toArray()[0]?.thread ?? null;
  }

  seen(token?: string) {
    if (token) this.sql.exec('UPDATE conversations SET unread_visitor = 0 WHERE token = ?', token);
  }

  /** Counts that someone opened the window, to tell "nobody opens it" from "nobody writes". */
  opened() {
    if (!this.enabled()) return;
    this.sql.exec('INSERT INTO opens (day, count) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET count = count + 1', Math.floor(Date.now() / DAY_MS));
  }

  // ---- Admin ----
  overview(): Omit<ChatOverview, 'notifies' | 'replies'> {
    const since = Date.now() - 7 * DAY_MS;
    const number = (query: string, value: number) => this.sql.exec<{ n: number }>(query, value).one().n;
    return {
      enabled: this.enabled(),
      opens: number('SELECT COALESCE(SUM(count), 0) AS n FROM opens WHERE day > ?', Math.floor(since / DAY_MS)),
      started: number('SELECT COUNT(*) AS n FROM conversations WHERE created_at > ?', since),
      received: number('SELECT COUNT(*) AS n FROM messages WHERE from_admin = 0 AND created_at > ?', since),
      conversations: this.sql.exec<Conversation & Record<string, SqlStorageValue>>(`
        SELECT c.id, c.name, c.unread_admin AS unread, m.text AS last_text, m.from_admin AS last_from_admin, m.created_at AS last_at
        FROM conversations c JOIN messages m ON m.id = (SELECT MAX(id) FROM messages WHERE conversation = c.id)
        ORDER BY m.id DESC LIMIT 200`).toArray(),
    };
  }

  /** One conversation; reading it clears its unread count. */
  read(id: string): ChatMessage[] {
    this.sql.exec('UPDATE conversations SET unread_admin = 0 WHERE id = ?', id);
    return this.messages(id);
  }

  reply(id: string, text: string): boolean {
    if (!this.sql.exec('SELECT 1 FROM conversations WHERE id = ?', id).toArray().length) return false;
    this.add(id, true, text);
    return true;
  }

  remove(id: string) {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM messages WHERE conversation = ?', id);
      this.sql.exec('DELETE FROM conversations WHERE id = ?', id);
    });
    this.announce(id);
  }

  setEnabled(on: boolean) {
    this.sql.exec("INSERT INTO settings (key, value) VALUES ('enabled', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", on ? 1 : 0);
    this.announce();
  }

  // ---- Sockets ----
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const tag = url.searchParams.has('admin') ? ADMIN : this.find(url.searchParams.get('token') ?? undefined)?.id;
    if (!tag) return new Response('No conversation', { status: 404 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Full', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [tag]);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket) {
    ws.close(1008, 'Read only');
  }

  /** Tells the admin and one visitor (or everyone) to load the chat again. */
  private announce(conversation?: string) {
    const sockets = conversation
      ? [...this.ctx.getWebSockets(conversation), ...this.ctx.getWebSockets(ADMIN)]
      : this.ctx.getWebSockets();
    for (const ws of sockets) {
      try { ws.send('changed'); } catch { /* already closing */ }
    }
  }
}
