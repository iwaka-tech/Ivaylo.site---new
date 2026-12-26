import { SITE_URL } from '../site.config';
import type { Env } from './env';

/*
 * New chat messages go to the admin's Discord channel. With only DISCORD_WEBHOOK_URL they are plain
 * notifications. With DISCORD_BOT_TOKEN too, a bot sends them with a button for answering, and Discord
 * calls /api/discord with the answer. The bot uses the webhook's channel.
 */

const API = 'https://discord.com/api/v10';
export const INTERACTIONS_PATH = '/api/discord';
const REPLY = 'reply:';
/** View the channel, send messages, embed links */
const BOT_PERMISSIONS = 1024 + 2048 + 16384;
/** Administrator or Manage Server */
const ADMIN_PERMISSIONS = 8n | 32n;

/** A secret without the spaces or quotes that are easily copied with it. */
const clean = (value?: string) => value?.trim().replace(/^["'<]+|["'>]+$/g, '').trim() ?? '';
const webhook = (env: Env) => clean(env.DISCORD_WEBHOOK_URL);
const botToken = (env: Env) => clean(env.DISCORD_BOT_TOKEN).replace(/^Bot\s+/i, '');

export const hasDiscord = (env: Env) => !!webhook(env);
export const hasBot = (env: Env) => !!botToken(env);

// ---- Requests ----
/** One request, tried again once when Discord is busy. Throws only when there is no connection. */
async function request(url: string | URL, method: string, data?: unknown, token?: string): Promise<Response> {
  const send = () => fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': `DiscordBot (${SITE_URL}, 1.0)`,
      ...(token ? { Authorization: `Bot ${token}` } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(8000),
  });
  const res = await send();
  if (res.status !== 429 && res.status < 500) return res;
  const wait = Math.min(Number(res.headers.get('retry-after')) || 1, 5);
  await new Promise((done) => setTimeout(done, wait * 1000));
  return send();
}

const refused = (status: number) => status === 429
  ? 'Discord ограничава заявките в момента (грешка 429). Опитай пак след малко.'
  : `Discord отказа (грешка ${status}).`;
const NO_CONNECTION = 'Няма връзка с Discord.'; // the error itself could hold a secret

// ---- What the bot remembers ----
interface Bot { key: string; channel: string }

const loadBot = async (env: Env): Promise<Bot | null> => {
  const value = await env.DB.prepare("SELECT value FROM settings WHERE key = 'discord_bot'").first<string>('value');
  return value ? JSON.parse(value) : null;
};

// ---- Sending ----
const message = (name: string | null, text: string) => ({
  content: `Ново съобщение в чата: ${SITE_URL}/admin`,
  embeds: [{ author: { name: name || 'Гост' }, description: text }],
  allowed_mentions: { parse: [] }, // a visitor can't ping the server
});

async function sendWithWebhook(env: Env, name: string | null, text: string): Promise<string | null> {
  const url = webhookUrl(env);
  if (typeof url === 'string') return url;
  const { status, ok } = await request(url, 'POST', message(name, text));
  if (ok) return null;
  return status === 401 || status === 404 ? unknownWebhook(status) : refused(status);
}

/** The checked address, or what is wrong with it. */
function webhookUrl(env: Env): URL | string {
  const address = webhook(env);
  if (!address) return 'Сайтът не вижда DISCORD_WEBHOOK_URL. Добави го в worker-а ivaylog и натисни Deploy.';
  const url = URL.parse(address);
  if (!url || !/^\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+\/?$/.test(url.pathname)) {
    return 'Стойността на DISCORD_WEBHOOK_URL не е webhook адрес. Трябва да започва с https://discord.com/api/webhooks/.';
  }
  return url;
}
const unknownWebhook = (status: number) => `Discord не познава този webhook (грешка ${status}). Изтрит е или адресът не е копиран целият.`;

/** Tells the admin about a chat message. Returns why it failed, or null. */
export async function sendToDiscord(env: Env, conversation: string, name: string | null, text: string): Promise<string | null> {
  try {
    const token = botToken(env);
    const bot = token ? await loadBot(env) : null;
    if (bot) {
      const res = await request(`${API}/channels/${bot.channel}/messages`, 'POST', {
        ...message(name, text),
        components: [{ type: 1, components: [{ type: 2, style: 1, label: 'Отговори', custom_id: REPLY + conversation }] }],
      }, token).catch(() => null);
      if (res?.ok) return null;
      console.error('The Discord bot could not send, using the webhook:', res?.status);
    }
    return await sendWithWebhook(env, name, text);
  } catch {
    return NO_CONNECTION;
  }
}

// ---- Setting up ----
export interface DiscordCheck { error?: string; replies?: boolean; invite?: string }

/** Sends a test message and, when there is a bot token, connects the bot to the site. Safe to repeat. */
export async function checkDiscord(env: Env): Promise<DiscordCheck> {
  try {
    const token = botToken(env);
    if (!token) {
      const error = await sendWithWebhook(env, 'Проба', 'Известията от сайта работят.');
      return error ? { error } : { replies: false };
    }

    const url = webhookUrl(env);
    if (typeof url === 'string') return { error: url };
    const hook = await request(url, 'GET');
    if (!hook.ok) return { error: hook.status === 401 || hook.status === 404 ? unknownWebhook(hook.status) : refused(hook.status) };
    const { channel_id: channel } = await hook.json<{ channel_id: string }>();

    const me = await request(`${API}/applications/@me`, 'GET', undefined, token);
    if (me.status === 401) return { error: 'Discord не приема DISCORD_BOT_TOKEN. Копирай го пак от страницата Bot на приложението.' };
    if (!me.ok) return { error: refused(me.status) };
    const app = await me.json<{ id: string; verify_key: string }>();

    const sent = await request(`${API}/channels/${channel}/messages`, 'POST', {
      embeds: [{ author: { name: 'Проба' }, description: 'Ботът вижда канала. Под новите съобщения от чата ще има бутон „Отговори“.' }],
    }, token);
    if (sent.status === 403 || sent.status === 404) {
      return {
        error: 'Ботът още не е в сървъра или няма достъп до канала. Покани го и натисни пак.',
        invite: `https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot&permissions=${BOT_PERMISSIONS}`,
      };
    }
    if (!sent.ok) return { error: refused(sent.status) };

    // Saved first: Discord checks the address with signed requests before it accepts it
    const bot: Bot = { key: app.verify_key, channel };
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('discord_bot', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
      .bind(JSON.stringify(bot)).run();
    const linked = await request(`${API}/applications/@me`, 'PATCH', { interactions_endpoint_url: SITE_URL + INTERACTIONS_PATH }, token);
    if (!linked.ok) return { error: `Ботът пише в канала, но Discord не прие адреса за отговорите (грешка ${linked.status}).` };
    return { replies: true };
  } catch {
    return { error: NO_CONNECTION };
  }
}

// ---- Answers from Discord ----
const bytes = (hex: string) => new Uint8Array((hex.match(/../g) ?? []).map((pair) => parseInt(pair, 16)));

async function isFromDiscord(key: string, signature: string, timestamp: string, raw: string): Promise<boolean> {
  if (!/^[0-9a-f]{128}$/i.test(signature) || !(Math.abs(Date.now() / 1000 - Number(timestamp)) < 300)) return false;
  const publicKey = await crypto.subtle.importKey('raw', bytes(key), { name: 'Ed25519' }, false, ['verify']);
  return crypto.subtle.verify('Ed25519', publicKey, bytes(signature), new TextEncoder().encode(timestamp + raw));
}

const onlyForYou = (content: string) => ({ type: 4, data: { content, flags: 64 } });

/**
 * Handles a call from Discord: its check, a press of the button (opens a form) and the sent form.
 * Returns null when the call is not signed by Discord.
 */
export async function answerDiscord(env: Env, headers: Headers, raw: string, reply: (id: string, text: string) => Promise<string | null>): Promise<object | null> {
  const bot = await loadBot(env);
  if (!bot) return null;
  if (!(await isFromDiscord(bot.key, headers.get('x-signature-ed25519') ?? '', headers.get('x-signature-timestamp') ?? '', raw))) return null;

  const call = JSON.parse(raw);
  if (call.type === 1) return { type: 1 };

  const id: unknown = call.data?.custom_id;
  if (typeof id !== 'string' || !id.startsWith(REPLY)) return onlyForYou('Не познавам тази команда.');
  if (call.channel_id !== bot.channel || !(BigInt(call.member?.permissions ?? 0) & ADMIN_PERMISSIONS)) {
    return onlyForYou('Само администратор на сървъра може да отговаря.');
  }

  if (call.type === 3) {
    return {
      type: 9,
      data: {
        custom_id: id,
        title: 'Отговор в чата',
        components: [{ type: 18, label: 'Съобщение', component: { type: 4, custom_id: 'text', style: 2, min_length: 1, max_length: 2000, required: true } }],
      },
    };
  }
  if (call.type === 5) {
    const text: unknown = call.data.components?.[0]?.component?.value;
    const error = await reply(id.slice(REPLY.length), typeof text === 'string' ? text : '');
    if (error) return onlyForYou(error);
    return { type: 4, data: { embeds: [{ author: { name: 'Твоят отговор' }, description: (text as string).trim() }], allowed_mentions: { parse: [] } } };
  }
  return onlyForYou('Не познавам тази команда.');
}
