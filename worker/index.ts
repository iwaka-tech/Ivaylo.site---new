import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { SITE_URL } from '../site.config';
import type { Env } from './env';
import { GAME_IDS } from '../src/games/ids';
import { MAX_CHAT_NAME, MAX_CHAT_TEXT } from '../src/lib/chat';
import { answerDiscord, checkDiscord, hasBot, hasDiscord, INTERACTIONS_PATH } from './discord';
import { renderPage } from './pages';
import { getUsage } from './usage';

export { ChatRoom } from './chat';
export { Gate } from './gate';
export { LiveRoom } from './live';

type App = { Bindings: Env };
type Ctx = Context<App>;

const DAY = 24 * 60 * 60;
const SESSION_TTL = DAY;
const UPLOAD_FOLDER = 'ivaylo_blog';

const app = new Hono<App>();

// ---- Helpers ----
const cookie = (c: Ctx, name: string, value: string, maxAge: number) =>
  setCookie(c, name, value, { httpOnly: true, maxAge, sameSite: 'Lax', path: '/', secure: new URL(c.req.url).protocol === 'https:' });

const gate = (c: Ctx) => c.env.GATE.get(c.env.GATE.idFromName('main'));
const chat = (c: Ctx) => c.env.CHAT.get(c.env.CHAT.idFromName('main'));
const live = (c: Ctx) => c.env.LIVE.get(c.env.LIVE.idFromName('main'));

/** The JSON body, or an empty object when it is missing, broken or not an object. */
const body = async (c: Ctx): Promise<Record<string, any>> => {
  const data = await c.req.json().catch(() => null);
  return data && typeof data === 'object' ? data : {};
};

const rateLimit = (name: string, max: number, windowSec: number): MiddlewareHandler<App> => async (c, next) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const wait = await gate(c).hit(`${name}:${ip}`, max, windowSec * 1000);
  if (wait) {
    c.header('Retry-After', String(wait));
    return c.json({ error: 'Твърде много заявки. Опитай пак след малко.' }, 429);
  }
  await next();
};

const isAdmin = async (c: Ctx): Promise<boolean> => {
  const token = getCookie(c, 'admin_token');
  if (!token || token.length !== 64) return false;
  return !!(await c.env.DB.prepare('SELECT 1 FROM sessions WHERE token = ? AND expires_at > ?').bind(token, Date.now()).first());
};

const requireAdmin: MiddlewareHandler<App> = async (c, next) => {
  if (!(await isAdmin(c))) return c.json({ error: 'Unauthorized' }, 401);
  await next();
};

const hex = (bytes: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const digest = async (algorithm: 'SHA-1' | 'SHA-256', text: string) =>
  hex(await crypto.subtle.digest(algorithm, new TextEncoder().encode(text)));

const isValidComment = (content: unknown): content is string =>
  typeof content === 'string' && !!content.trim() && content.length <= 2000;

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'Internal server error' }, 500);
});
app.notFound((c) => {
  const { pathname } = new URL(c.req.url);
  if (pathname.startsWith('/api/') || !['GET', 'HEAD'].includes(c.req.method)) return c.json({ error: 'Not found' }, 404);
  if (/\.\w+$/.test(pathname)) return c.text('Not found', 404); // a missing file
  return renderPage(c.env, new URL(c.req.url));
});

app.use(async (c, next) => {
  await next();
  if (c.res.status !== 101) c.header('X-Content-Type-Options', 'nosniff');
});

// ---- Live layer ----
const requireSocket: MiddlewareHandler<App> = async (c, next) => {
  if (c.req.header('upgrade')?.toLowerCase() !== 'websocket') return c.text('Expected WebSocket', 426);
  const origin = c.req.header('origin');
  if (origin && URL.parse(origin)?.host !== new URL(c.req.url).host) return c.text('Forbidden', 403);
  await next();
};

app.get('/api/live', requireSocket, (c) => live(c).fetch(c.req.raw));

app.get('/api/health', async (c) => c.json({ status: 'ok', players: await live(c).count() }));

// ---- Admin session ----
app.post('/api/login', rateLimit('login', 5, 15 * 60), async (c) => {
  const { username, password } = await body(c);
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > 200) {
    return c.json({ error: 'Invalid credentials' }, 400);
  }

  // Until the password is changed from the admin panel, the ADMIN_PASSWORD secret is the password.
  const saved = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'admin_pass'").first<string>('value');
  let matches = false;
  if (saved) {
    matches = await gate(c).verify(password, saved);
  } else if (c.env.ADMIN_PASSWORD) {
    matches = (await digest('SHA-256', password)) === (await digest('SHA-256', c.env.ADMIN_PASSWORD));
  } else {
    return c.json({ error: 'Server configuration error' }, 500);
  }
  if (!matches || username !== (c.env.ADMIN_USER || 'admin')) return c.json({ error: 'Invalid credentials' }, 401);

  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    c.env.DB.prepare('INSERT INTO sessions (token, expires_at) VALUES (?, ?)').bind(token, Date.now() + SESSION_TTL * 1000),
  ]);
  cookie(c, 'admin_token', token, SESSION_TTL);
  return c.json({ success: true });
});

app.post('/api/logout', async (c) => {
  const token = getCookie(c, 'admin_token');
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  deleteCookie(c, 'admin_token', { path: '/' });
  return c.json({ success: true });
});

app.get('/api/check-auth', async (c) => c.json({ authenticated: await isAdmin(c) }));

app.post('/api/change-password', requireAdmin, async (c) => {
  const { newPassword } = await body(c);
  if (typeof newPassword !== 'string' || newPassword.length < 10 || newPassword.length > 200) {
    return c.json({ error: 'Паролата трябва да е поне 10 знака.' }, 400);
  }
  const hashed = await gate(c).hash(newPassword);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('admin_pass', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(hashed),
    // Log out every other session
    c.env.DB.prepare('DELETE FROM sessions WHERE token != ?').bind(getCookie(c, 'admin_token')!),
  ]);
  return c.json({ success: true });
});

app.get('/api/usage', requireAdmin, async (c) => c.json(await getUsage(c.env)));

// ---- Media ----
// The browser uploads straight to Cloudinary with this signature, so big files never pass through the worker.
app.post('/api/upload-signature', requireAdmin, async (c) => {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = c.env;
  if (!cloudName || !apiKey || !secret) return c.json({ error: 'Качването на файлове не е настроено.' }, 503);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = await digest('SHA-1', `folder=${UPLOAD_FOLDER}&timestamp=${timestamp}${secret}`);
  return c.json({ cloudName, apiKey, timestamp, folder: UPLOAD_FOLDER, signature });
});

// ---- Articles ----
const MEDIA_TYPES = ['image', 'audio', 'video'];

/** Checks an article sent by the admin panel. Returns an error message or the clean values. */
const parseArticle = (data: Record<string, any>) => {
  const { title, content, category, tag, media_url, media_type } = data;
  if (typeof title !== 'string' || !title.trim()) return 'Липсва заглавие.';
  if (typeof content !== 'string') return 'Липсва съдържание.';
  if (typeof category !== 'string' || !category) return 'Липсва категория.';
  if (media_url != null && (typeof media_url !== 'string' || !media_url.startsWith('https://res.cloudinary.com/') || !MEDIA_TYPES.includes(media_type))) {
    return 'Невалиден файл.';
  }
  return { title, content, category, tag: typeof tag === 'string' && tag ? tag : null, media_url: media_url ?? null, media_type: media_url ? media_type : null };
};

app.get('/api/articles', async (c) => {
  const category = c.req.query('category');
  const { results } = category
    ? await c.env.DB.prepare('SELECT * FROM articles WHERE category = ? ORDER BY created_at DESC').bind(category).all()
    : await c.env.DB.prepare('SELECT * FROM articles ORDER BY created_at DESC').all();
  return c.json(results);
});

app.get('/api/articles/:id', async (c) => {
  const article = await c.env.DB.prepare('SELECT * FROM articles WHERE id = ?').bind(c.req.param('id')).first();
  return article ? c.json(article) : c.json({ error: 'Not found' }, 404);
});

app.post('/api/articles', requireAdmin, async (c) => {
  const a = parseArticle(await body(c));
  if (typeof a === 'string') return c.json({ error: a }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO articles (id, title, content, category, tag, media_url, media_type) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, a.title, a.content, a.category, a.tag, a.media_url, a.media_type).run();
  return c.json({ success: true, id });
});

app.put('/api/articles/:id', requireAdmin, async (c) => {
  const a = parseArticle(await body(c));
  if (typeof a === 'string') return c.json({ error: a }, 400);
  // Without a new file the current one stays
  const { meta } = await c.env.DB.prepare(
    `UPDATE articles SET title = ?1, content = ?2, category = ?3, tag = ?4,
       media_type = CASE WHEN ?5 IS NULL THEN media_type ELSE ?6 END, media_url = COALESCE(?5, media_url) WHERE id = ?7`)
    .bind(a.title, a.content, a.category, a.tag, a.media_url, a.media_type, c.req.param('id')).run();
  return meta.changes ? c.json({ success: true }) : c.json({ error: 'Not found' }, 404);
});

app.delete('/api/articles/:id', requireAdmin, async (c) => {
  await c.env.DB.prepare('DELETE FROM articles WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ success: true });
});

// ---- Comments ----
/** The visitor's comment token. Old cookies may hold the words "undefined" or "null". */
const commenterToken = (c: Ctx) => {
  const token = getCookie(c, 'commenter_token');
  return token && token !== 'undefined' && token !== 'null' ? token : null;
};

app.get('/api/articles/:id/comments', async (c) => {
  const token = commenterToken(c);
  const admin = await isAdmin(c);
  const { results } = await c.env.DB.prepare('SELECT * FROM comments WHERE article_id = ? ORDER BY created_at ASC').bind(c.req.param('id')).all();
  return c.json(results.map(({ author_token, ...row }) => ({
    ...row,
    is_owner: !!token && author_token === token,
    can_moderate: admin,
    is_admin: row.is_admin === 1,
  })));
});

app.post('/api/articles/:id/comments', rateLimit('comment', 8, 60), async (c) => {
  const { name, instagram, content, parent_id } = await body(c);
  if (!isValidComment(content)) return c.json({ error: 'Коментарът трябва да е между 1 и 2000 знака.' }, 400);
  if ([name, instagram].some((v) => v && (typeof v !== 'string' || v.length > 60)) || (parent_id && typeof parent_id !== 'string')) {
    return c.json({ error: 'Невалидно име или Instagram.' }, 400);
  }

  const articleId = c.req.param('id');
  if (!(await c.env.DB.prepare('SELECT 1 FROM articles WHERE id = ?').bind(articleId).first())) return c.json({ error: 'Not found' }, 404);

  let token = commenterToken(c);
  if (!token) {
    token = crypto.randomUUID();
    cookie(c, 'commenter_token', token, 365 * DAY);
  }
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO comments (id, article_id, parent_id, name, instagram, content, author_token, is_admin) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, articleId, parent_id || null, name || 'Анонимен', instagram || null, content, token, (await isAdmin(c)) ? 1 : 0).run();
  return c.json({ success: true, id });
});

/** Null when the visitor may change the comment (its author or the admin), otherwise the error response. */
const denyComment = async (c: Ctx, id: string) => {
  const comment = await c.env.DB.prepare('SELECT author_token FROM comments WHERE id = ?').bind(id).first<{ author_token: string | null }>();
  if (!comment) return c.json({ error: 'Comment not found' }, 404);
  const token = commenterToken(c);
  if ((token && comment.author_token === token) || (await isAdmin(c))) return null;
  return c.json({ error: 'Forbidden' }, 403);
};

const deleteComment = async (c: Ctx, id: string) => {
  await c.env.DB.prepare('DELETE FROM comments WHERE id = ?1 OR parent_id = ?1').bind(id).run();
  return c.json({ success: true });
};

app.put('/api/comments/:id', rateLimit('comment-edit', 20, 60), async (c) => {
  const { content } = await body(c);
  if (!isValidComment(content)) return c.json({ error: 'Невалиден коментар.' }, 400);
  const id = c.req.param('id');
  const denied = await denyComment(c, id);
  if (denied) return denied;
  await c.env.DB.prepare('UPDATE comments SET content = ? WHERE id = ?').bind(content, id).run();
  return c.json({ success: true });
});

app.delete('/api/user-comments/:id', async (c) => {
  const id = c.req.param('id');
  return (await denyComment(c, id)) ?? deleteComment(c, id);
});

app.delete('/api/comments/:id', requireAdmin, (c) => deleteComment(c, c.req.param('id')));

// ---- Votes ----
// Voting the same way again removes the vote; voting the other way switches it.
const vote = async (c: Ctx, table: 'articles' | 'comments', id: string) => {
  const { type } = await body(c);
  if (type !== 'like' && type !== 'dislike') return c.json({ error: 'Invalid type' }, 400);

  const db = c.env.DB;
  if (!(await db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).bind(id).first())) return c.json({ error: 'Not found' }, 404);

  let voter = getCookie(c, 'voter_token');
  if (!voter) {
    voter = crypto.randomUUID();
    cookie(c, 'voter_token', voter, 365 * DAY);
  }
  const old = await db.prepare('SELECT type FROM votes WHERE target_id = ? AND voter = ?').bind(id, voter).first<string>('type');

  // A batch is one transaction; the EXISTS check and the primary key keep parallel clicks from counting twice
  const steps: D1PreparedStatement[] = [];
  if (old) {
    const column = old === 'like' ? 'likes' : 'dislikes';
    steps.push(
      db.prepare(`UPDATE ${table} SET ${column} = ${column} - 1
        WHERE id = ?1 AND EXISTS (SELECT 1 FROM votes WHERE target_id = ?1 AND voter = ?2 AND type = ?3)`).bind(id, voter, old),
      db.prepare('DELETE FROM votes WHERE target_id = ? AND voter = ? AND type = ?').bind(id, voter, old));
  }
  if (old !== type) {
    const column = type === 'like' ? 'likes' : 'dislikes';
    steps.push(
      db.prepare('INSERT INTO votes (target_id, voter, type) VALUES (?, ?, ?)').bind(id, voter, type),
      db.prepare(`UPDATE ${table} SET ${column} = ${column} + 1 WHERE id = ?`).bind(id));
  }
  await db.batch(steps);
  return c.json({ success: true });
};
app.post('/api/articles/:id/vote', rateLimit('vote', 30, 60), (c) => vote(c, 'articles', c.req.param('id')));
app.post('/api/comments/:id/vote', rateLimit('vote', 30, 60), (c) => vote(c, 'comments', c.req.param('id')));

// ---- Direct chat ----
// A visitor's conversation belongs to the random token in their cookie.
const chatToken = (c: Ctx) => getCookie(c, 'chat_token');
const chatText = (value: unknown) => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text && text.length <= MAX_CHAT_TEXT ? text : null;
};
const badChatText = (c: Ctx) => c.json({ error: `Съобщението трябва да е между 1 и ${MAX_CHAT_TEXT} знака.` }, 400);

app.get('/api/chat', async (c) => c.json(await chat(c).visitor(chatToken(c))));

app.post('/api/chat', rateLimit('chat', 10, 60), rateLimit('chat-day', 200, DAY), async (c) => {
  const { text: rawText, name } = await body(c);
  const text = chatText(rawText);
  if (!text) return badChatText(c);
  if (name && (typeof name !== 'string' || name.length > MAX_CHAT_NAME)) return c.json({ error: 'Името е твърде дълго.' }, 400);

  const token = chatToken(c) ?? crypto.randomUUID();
  if (!(await chat(c).send(token, name?.trim() || null, text))) return c.json({ error: 'Чатът е изключен в момента.' }, 403);
  cookie(c, 'chat_token', token, 365 * DAY);
  c.executionCtx.waitUntil(chat(c).notify(token, text));
  return c.json({ success: true });
});

app.post('/api/chat/seen', async (c) => {
  await chat(c).seen(chatToken(c));
  return c.json({ success: true });
});

app.post('/api/chat/opened', rateLimit('chat-opened', 10, 60), async (c) => {
  if (!(await isAdmin(c))) await chat(c).opened();
  return c.json({ success: true });
});

app.get('/api/chat/live', requireSocket, (c) =>
  chat(c).fetch(new Request(`https://chat/?token=${encodeURIComponent(chatToken(c) ?? '')}`, c.req.raw)));

app.get('/api/admin/chat', requireAdmin, async (c) => c.json({ ...(await chat(c).overview()), notifies: hasDiscord(c.env), replies: hasBot(c.env) }));
app.post('/api/admin/discord-test', requireAdmin, async (c) => {
  return c.json(await checkDiscord(c.env));
});
app.post(INTERACTIONS_PATH, async (c) => {
  const answer = await answerDiscord(c.env, c.req.raw.headers, await c.req.text(), async (id) => chat(c).threadOf(id), async (id, rawText) => {
    const text = chatText(rawText);
    if (!text) return 'Съобщението е празно.';
    return (await chat(c).reply(id, text)) ? null : 'Разговорът вече не съществува.';
  });
  return answer ? c.json(answer) : c.json({ error: 'Invalid signature' }, 401);
});
app.put('/api/admin/chat', requireAdmin, async (c) => {
  const { enabled } = await body(c);
  if (typeof enabled !== 'boolean') return c.json({ error: 'Invalid value' }, 400);
  await chat(c).setEnabled(enabled);
  return c.json({ success: true });
});
app.get('/api/admin/chat/live', requireAdmin, requireSocket, (c) => chat(c).fetch(new Request('https://chat/?admin', c.req.raw)));
app.get('/api/admin/chat/:id', requireAdmin, async (c) => c.json(await chat(c).read(c.req.param('id'))));
app.post('/api/admin/chat/:id', requireAdmin, async (c) => {
  const text = chatText((await body(c)).text);
  if (!text) return badChatText(c);
  if (!(await chat(c).reply(c.req.param('id'), text))) return c.json({ error: 'Разговорът вече не съществува.' }, 404);
  return c.json({ success: true });
});
app.delete('/api/admin/chat/:id', requireAdmin, async (c) => {
  await chat(c).remove(c.req.param('id'));
  return c.json({ success: true });
});

// ---- SEO ----
app.get('/robots.txt', (c) =>
  c.text(`User-agent: *\nDisallow: /admin\nDisallow: /login\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`));

// Proves to Google Search Console who owns the site; it must stay. A static .html file would be redirected.
const GOOGLE_FILE = 'googlee969e16ff6e4d479.html';
app.get(`/${GOOGLE_FILE}`, (c) => c.html(`google-site-verification: ${GOOGLE_FILE}`));

app.get('/sitemap.xml', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, created_at FROM articles ORDER BY created_at DESC').all<{ id: string; created_at: string }>();
  const urls = [
    ...['/', '/blog', '/useful', '/games', ...GAME_IDS.map((id) => `/games/${id}`)].map((path) => `<url><loc>${SITE_URL}${path}</loc></url>`),
    ...results.map((a) => {
      const date = /^\d{4}-\d{2}-\d{2}/.exec(a.created_at)?.[0];
      return `<url><loc>${SITE_URL}/article/${encodeURIComponent(a.id)}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`;
    }),
  ];
  return c.body(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
    200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
});

export default app;
