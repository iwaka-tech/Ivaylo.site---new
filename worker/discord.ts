import { SITE_URL } from '../site.config';
import type { Env } from './env';

/** The webhook address, without the spaces or quotes that are easily copied with it. */
const webhook = (env: Env) => env.DISCORD_WEBHOOK_URL?.trim().replace(/^["'<]+|["'>]+$/g, '').trim() ?? '';

export const hasDiscord = (env: Env) => !!webhook(env);

/** Sends a chat message to the admin's Discord channel. Returns why it failed, or null. Never shows the secret address. */
export async function sendToDiscord(env: Env, name: string | null, text: string): Promise<string | null> {
  const address = webhook(env);
  if (!address) return 'Сайтът не вижда DISCORD_WEBHOOK_URL. Добави го в worker-а ivaylog и натисни Deploy.';
  const url = URL.parse(address);
  if (!url || !/^\/api\/(v\d+\/)?webhooks\/\d+\/[\w-]+\/?$/.test(url.pathname)) {
    return 'Стойността на DISCORD_WEBHOOK_URL не е webhook адрес. Трябва да започва с https://discord.com/api/webhooks/.';
  }

  const send = () => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': `ivaylog (${SITE_URL}, 1.0)` },
    body: JSON.stringify({
      content: `Ново съобщение в чата: ${SITE_URL}/admin`,
      embeds: [{ author: { name: name || 'Гост' }, description: text }],
      allowed_mentions: { parse: [] }, // a visitor can't ping the server
    }),
    signal: AbortSignal.timeout(8000),
  });

  try {
    let res = await send();
    if (res.status === 429 || res.status >= 500) {
      const wait = Math.min(Number(res.headers.get('retry-after')) || 1, 5);
      await new Promise((done) => setTimeout(done, wait * 1000));
      res = await send();
    }
    if (res.ok) return null;
    if (res.status === 401 || res.status === 404) return `Discord не познава този webhook (грешка ${res.status}). Изтрит е или адресът не е копиран целият.`;
    if (res.status === 429) return 'Discord ограничава заявките в момента (грешка 429). Опитай пак след малко.';
    return `Discord отказа съобщението (грешка ${res.status}).`;
  } catch {
    return 'Няма връзка с Discord.'; // the error itself could hold the secret address
  }
}
