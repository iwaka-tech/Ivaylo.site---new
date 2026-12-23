import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

type Vector3 = { x: number; y: number; z: number };
type Player = { id: string; color: string; position: Vector3 | null };
type ForceField = {
  id: string;
  position: Vector3;
  type: 'attractor' | 'repulsor';
  ownerId: string;
  createdAt: number;
  color: string;
};

const COLORS = ['#FF3366', '#33CCFF', '#FF9933', '#33FF99', '#CC33FF', '#FFFF33', '#FF3333', '#3333FF'];
const MAX_VISITORS = 100;
const MAX_MESSAGE = 4 * 1024;
const MAX_MESSAGES_PER_SECOND = 100;
const FORCE_TTL_MS = 10_500;
const SYNC_MS = 50;

const isFiniteVec = (v: any): v is Vector3 =>
  v && typeof v === 'object' && [v.x, v.y, v.z].every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e4);
const vec = ({ x, y, z }: Vector3): Vector3 => ({ x, y, z });

/**
 * The live layer: every visitor's cursor and the force fields they drop.
 * Updates are sent only when something moved, so while visitors are idle the object
 * can hibernate with their sockets open and uses none of the free daily quota.
 * Player data is kept on the socket itself, which survives hibernation.
 */
export class LiveRoom extends DurableObject<Env> {
  private forces = new Map<string, ForceField>();
  private rate = new WeakMap<WebSocket, { since: number; count: number; lastForce: number }>();
  private syncTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by Cloudflare without waking the object
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  count(): number {
    return this.ctx.getWebSockets().length;
  }

  async fetch(): Promise<Response> {
    if (this.count() >= MAX_VISITORS) return new Response('Full', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    const player: Player = {
      id: crypto.randomUUID(),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      position: null,
    };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(player);
    server.send(JSON.stringify({
      type: 'init', id: player.id, color: player.color, players: this.players(), forceFields: [...this.forces.values()],
    }));
    this.broadcast({ type: 'player_joined', player }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const size = typeof message === 'string' ? message.length : message.byteLength;
    if (size > MAX_MESSAGE) return ws.close(1009, 'Too big');

    const now = Date.now();
    const rate = this.rate.get(ws) ?? { since: now, count: 0, lastForce: 0 };
    this.rate.set(ws, rate);
    if (now - rate.since > 1000) { rate.since = now; rate.count = 0; }
    if (++rate.count > MAX_MESSAGES_PER_SECOND) return ws.close(1008, 'Too fast');

    let data: any;
    try { data = JSON.parse(message as string); } catch { return; }
    if (!data || typeof data !== 'object' || !isFiniteVec(data.position)) return;
    const player = ws.deserializeAttachment() as Player;

    if (data.type === 'cursor') {
      player.position = vec(data.position);
      ws.serializeAttachment(player);
      this.scheduleSync();
    } else if (data.type === 'add_force') {
      if (now - rate.lastForce < 300) return;
      if (data.forceType !== 'attractor' && data.forceType !== 'repulsor') return;
      if ([...this.forces.values()].filter((f) => f.ownerId === player.id).length >= 10) return;
      rate.lastForce = now;
      const force: ForceField = {
        id: crypto.randomUUID(), position: vec(data.position), type: data.forceType,
        ownerId: player.id, createdAt: now, color: player.color,
      };
      this.forces.set(force.id, force);
      this.broadcast({ type: 'force_added', force });
      setTimeout(() => {
        if (this.forces.delete(force.id)) this.sync(true);
      }, FORCE_TTL_MS);
    }
  }

  webSocketClose(ws: WebSocket) { this.leave(ws); }
  webSocketError(ws: WebSocket) { this.leave(ws); }

  private leave(ws: WebSocket) {
    const { id } = ws.deserializeAttachment() as Player;
    for (const [key, f] of this.forces) if (f.ownerId === id) this.forces.delete(key);
    this.broadcast({ type: 'player_left', id }, ws);
  }

  private players(): Player[] {
    return this.ctx.getWebSockets().map((ws) => ws.deserializeAttachment() as Player).filter(Boolean);
  }

  private scheduleSync() {
    if (this.syncTimer || this.count() < 2) return; // nobody else to tell
    this.syncTimer = setTimeout(() => { this.syncTimer = null; this.sync(false); }, SYNC_MS);
  }

  private sync(withForces: boolean) {
    this.broadcast({
      type: 'sync',
      players: this.players().filter((p) => p.position),
      ...(withForces ? { forceFields: [...this.forces.values()] } : {}),
    });
  }

  private broadcast(data: unknown, except?: WebSocket) {
    const message = JSON.stringify(data);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try { ws.send(message); } catch { /* already closing */ }
    }
  }
}
