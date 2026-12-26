import { SITE_NAME, SITE_URL } from '../site.config';
import { addArticle, changeArticle, parseArticle } from './articles';
import { ownMedia, signMediaUpload, uploadFromUrl, webUrl } from './cloudinary';
import { digest } from './crypto';
import type { Env } from './env';
import { UPLOAD_BOX_META, UPLOAD_BOX_URI, uploadBox, uploadPage } from './upload-box';

/*
 * An MCP server, so that Claude can write articles for the site. Whoever has MCP_KEY can publish.
 * There is no session: every request is answered on its own with plain JSON. Clients of the newer
 * protocol, which has no "initialize", go back to these versions on their own.
 */
export const MCP_PATH = '/api/mcp';
export const UPLOAD_PATH = '/api/mcp/upload';
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const MIN_KEY = 32;
const MAX_BODY = 1024 * 1024;
const APP_TYPE = 'text/html;profile=mcp-app';

const CATEGORIES: Record<string, string[]> = {
  blog: ['Преживявания', 'Мнения', 'Творби', 'Други'],
  useful: ['Програмиране - задачи', 'Как да...', 'Интересно', 'Други'],
};

const INSTRUCTIONS = `Статии за личния сайт ${SITE_URL}. Няма чернови: publish_article публикува веднага. Затова първо покажи на човека заглавието и целия текст и публикувай чак след като ги одобри. Пиши на български, разговорно и на „ти“, с негови думи и факти, без измислени преживявания и рекламни фрази. Когато човекът иска да сложи свой файл (GIF, снимка, видео, аудио), извикай upload_media: файл, прикачен в чата, не стига до сайта сам.`;

// ---- What an article may contain ----
const TAGS: Record<string, string[]> = {
  p: [], br: [], hr: [], h2: [], h3: [], h4: [], strong: [], b: [], em: [], i: [], u: [], s: [], sub: [], sup: [],
  ul: [], ol: ['start'], li: ['data-list'], blockquote: [], pre: [], code: [], span: [], div: [],
  table: [], thead: [], tbody: [], tr: [], th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'],
  a: ['href', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'],
  video: ['src', 'controls', 'controlslist', 'width', 'height'], audio: ['src', 'controls'],
};
const LINK = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;

/** Keeps only simple formatting. Any other tag is refused, so nothing disappears without a word. */
async function cleanHtml(env: Env, html: string): Promise<{ html: string } | { error: string }> {
  const refused = new Set<string>();
  const cleaned = await new HTMLRewriter()
    .on('*', {
      element(element) {
        const allowed = TAGS[element.tagName];
        if (!allowed) {
          refused.add(element.tagName);
          return;
        }
        for (const [name, value] of [...element.attributes]) {
          const known = allowed.includes(name) || name === 'class' || name === 'style';
          if (!known || ((name === 'href' || name === 'src') && !LINK.test(value))) element.removeAttribute(name);
          else if (name === 'src') element.setAttribute(name, webUrl(env, value));
        }
      },
    })
    .onDocument({ comments(comment) { comment.remove(); } })
    .transform(new Response(html))
    .text();
  return refused.size
    ? { error: `Тези тагове не са позволени: ${[...refused].join(', ')}. Позволени са: ${Object.keys(TAGS).join(', ')}.` }
    : { html: cleaned };
}

// ---- Tools ----
const text = (description: string, extra: object = {}) => ({ type: 'string', description, ...extra });
const FIELDS = {
  title: text('Заглавие, без HTML', { maxLength: 200 }),
  content: text('Текстът като прост HTML: p, h2, h3, ul, ol, li, strong, em, a, blockquote, pre, code, img, video controls, audio controls. GIF се слага с img. Без заглавието, то се показва отделно.'),
  category: text('blog = „Тефтера ми“, useful = „Хакове“', { enum: Object.keys(CATEGORIES) }),
  tag: text(`За blog: ${CATEGORIES.blog.join(', ')}. За useful: ${CATEGORIES.useful.join(', ')}.`),
  media_url: text('Снимка, GIF, видео или аудио за върха на статията: адресът от upload_media или друг публичен https адрес, от който файлът се копира.'),
};
const ID = { id: text('id на статията от list_articles') };

const TOOLS = [
  {
    name: 'upload_media',
    title: 'Качи файл',
    description: 'Качва файл на човека (GIF, снимка, видео, аудио) за статия. Показва в чата поле, в което човекът пуска файла; след това адресът му идва в разговора. Ако файлът е на диска ти и имаш команди с интернет, качи го сам с curl от отговора.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    _meta: { ui: { resourceUri: UPLOAD_BOX_URI, visibility: ['model', 'app'] } },
  },
  {
    name: 'list_articles',
    title: 'Списък на статиите',
    description: 'Всички статии в сайта, от най-новата, без текста им.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_article',
    title: 'Една статия',
    description: 'Една статия с целия ѝ текст като HTML.',
    inputSchema: { type: 'object', properties: ID, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'publish_article',
    title: 'Публикувай статия',
    description: 'Публикува нова статия. Излиза на сайта веднага, затова първо покажи текста на човека и изчакай да го одобри.',
    inputSchema: { type: 'object', properties: FIELDS, required: ['title', 'content', 'category'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: 'update_article',
    title: 'Промени статия',
    description: 'Променя публикувана статия веднага. Подай само полетата, които се сменят. content заменя целия текст, затова първо го прочети с get_article.',
    inputSchema: { type: 'object', properties: { ...ID, ...FIELDS }, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  },
];

/** Something the person or Claude can put right; shown to Claude as the tool's answer. */
class ToolError extends Error {}

const articleUrl = (id: string) => `${SITE_URL}/article/${id}`;
const find = async (env: Env, id: unknown) => {
  const article = typeof id === 'string' && await env.DB.prepare('SELECT * FROM articles WHERE id = ?').bind(id).first<Record<string, any>>();
  if (!article) throw new ToolError('Няма статия с това id. Виж ги с list_articles.');
  return article;
};

/** The checked article: the given fields over the ones it already has. */
async function build(env: Env, args: Record<string, unknown>, old: Record<string, any> = {}) {
  for (const [name, value] of Object.entries(args)) {
    if (value !== undefined && typeof value !== 'string') throw new ToolError(`Полето ${name} трябва да е текст.`);
  }
  const { title, content, media_url } = args as Record<string, string | undefined>;
  if (title !== undefined && title.length > 200) throw new ToolError('Заглавието е над 200 знака.');
  const category = args.category ?? old.category;
  if (args.category !== undefined && !Object.hasOwn(CATEGORIES, args.category as string)) throw new ToolError(`Категорията трябва да е ${Object.keys(CATEGORIES).join(' или ')}.`);
  const tag = args.tag ?? (args.category !== undefined && args.category !== old.category ? 'Други' : old.tag);
  if (args.tag !== undefined && !CATEGORIES[category]?.includes(args.tag as string)) throw new ToolError(`Етикетът трябва да е един от: ${CATEGORIES[category]?.join(', ')}.`);

  let html: string = old.content;
  if (content !== undefined) {
    const cleaned = await cleanHtml(env, content);
    if ('error' in cleaned) throw new ToolError(cleaned.error);
    html = cleaned.html;
  }
  const article = parseArticle({ title: title ?? old.title, content: html, category, tag });
  if (typeof article === 'string') throw new ToolError(article);
  // Last, so that a mistake in the text doesn't leave a file behind
  if (media_url) {
    const media = ownMedia(env, media_url) ?? await uploadFromUrl(env, media_url);
    if (typeof media === 'string') throw new ToolError(media);
    Object.assign(article, media);
  }
  return article;
}

// ---- Files ----
const pageKey = (env: Env, until: number) => digest('SHA-256', `upload-page:${until}:${env.MCP_KEY?.trim()}`);

async function startUpload(env: Env) {
  const upload = await signMediaUpload(env);
  if (!upload) throw new ToolError('Качването на файлове не е настроено: липсват ключовете за Cloudinary.');
  const until = Math.floor(Date.now() / 1000) + 3600;
  const fields = Object.entries(upload.fields).map(([name, value]) => `-F "${name}=${value}"`).join(' ');
  return {
    next: 'Ако човекът вижда поле за качване в чата, изчакай го да пусне файла там: адресът ще дойде в разговора. Ако не го вижда, дай му page. Ако файлът е на диска ти и имаш команди с интернет, пусни curl и вземи secure_url от отговора. Адреса сложи в media_url (върха на статията) или в content с img, video controls или audio controls.',
    page: `${SITE_URL}${UPLOAD_PATH}?until=${until}&key=${await pageKey(env, until)}`,
    curl: `curl -sS ${fields} -F "file=@ПЪТ_ДО_ФАЙЛА" "${upload.url}"`,
    limits: 'GIF и снимка до 10 MB, видео и аудио до 100 MB. Всичко важи един час.',
    upload,
  };
}

/** The upload box as an ordinary page, opened with the link from upload_media. */
export async function showUploadPage(env: Env, url: URL): Promise<Response> {
  const until = Number(url.searchParams.get('until'));
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY' };
  const valid = (env.MCP_KEY?.trim().length ?? 0) >= MIN_KEY && until * 1000 > Date.now() && url.searchParams.get('key') === await pageKey(env, until);
  const upload = valid ? await signMediaUpload(env) : null;
  return upload
    ? new Response(uploadPage(upload), { headers })
    : new Response('<!DOCTYPE html><meta charset="utf-8"><title>Линкът изтече</title><p>Линкът за качване изтече. Поискай нов от Claude.</p>', { status: 403, headers });
}

async function callTool(env: Env, name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'upload_media':
      return startUpload(env);
    case 'list_articles': {
      const { results } = await env.DB.prepare('SELECT id, title, category, tag, media_type, created_at, likes, dislikes FROM articles ORDER BY created_at DESC').all<{ id: string }>();
      return results.map((article) => ({ ...article, url: articleUrl(article.id) }));
    }
    case 'get_article': {
      const article = await find(env, args.id);
      return { ...article, url: articleUrl(article.id) };
    }
    case 'publish_article': {
      const id = await addArticle(env, await build(env, args));
      return { published: true, id, url: articleUrl(id) };
    }
    default: { // update_article
      const { id, ...fields } = args;
      const old = await find(env, id);
      if (!Object.keys(fields).length) throw new ToolError('Няма какво да се смени: подай поне едно поле.');
      if (!(await changeArticle(env, old.id, await build(env, fields, old)))) throw new ToolError('Статията вече е изтрита.');
      return { updated: true, id: old.id, url: articleUrl(old.id) };
    }
  }
}

// ---- Protocol ----
const hasKey = async (env: Env, headers: Headers) => {
  const key = env.MCP_KEY?.trim() ?? '';
  if (key.length < MIN_KEY) return false;
  const given = (headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim() || headers.get('x-api-key')?.trim() || '';
  // Compared as digests, so the time taken tells nothing about the key
  return (await digest('SHA-256', given)) === (await digest('SHA-256', key));
};

const isKnownOrigin = (request: Request) => {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  const host = URL.parse(origin)?.host;
  return host === new URL(request.url).host || host === 'claude.ai' || host === 'claude.com';
};

export async function answerMcp(env: Env, request: Request): Promise<Response> {
  const failure = (status: number, code: number, message: string, id: unknown = null) =>
    Response.json({ jsonrpc: '2.0', id, error: { code, message } }, { status });

  if (!isKnownOrigin(request)) return failure(403, -32000, 'Forbidden');
  if (!(await hasKey(env, request.headers))) return failure(401, -32000, 'Invalid or missing key');
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const version = request.headers.get('mcp-protocol-version');
  if (version && !VERSIONS.includes(version)) return failure(400, -32000, `Unsupported protocol version. Supported: ${VERSIONS.join(', ')}`);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return failure(413, -32000, 'Too big');
  let call: any;
  try { call = JSON.parse(raw); } catch { return failure(400, -32700, 'Parse error'); }
  if (!call || typeof call !== 'object' || Array.isArray(call) || call.jsonrpc !== '2.0' || typeof call.method !== 'string') return failure(400, -32600, 'Invalid request');
  if (call.id === undefined) return new Response(null, { status: 202 }); // a notification

  const answer = (result: unknown) => Response.json({ jsonrpc: '2.0', id: call.id, result });
  const params = call.params ?? {};
  switch (call.method) {
    case 'initialize':
      return answer({
        protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: SITE_NAME, title: 'IvayLog', version: '1.1.0', websiteUrl: SITE_URL },
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return answer({});
    case 'tools/list':
      return answer({ tools: TOOLS });
    case 'resources/list':
      return answer({ resources: [{ uri: UPLOAD_BOX_URI, name: 'upload', title: 'Поле за качване', mimeType: APP_TYPE, _meta: UPLOAD_BOX_META }] });
    case 'resources/templates/list':
      return answer({ resourceTemplates: [] });
    case 'resources/read':
      return params.uri === UPLOAD_BOX_URI
        ? answer({ contents: [{ uri: UPLOAD_BOX_URI, mimeType: APP_TYPE, text: uploadBox, _meta: UPLOAD_BOX_META }] })
        : failure(200, -32002, 'Resource not found', call.id);
    case 'tools/call': {
      if (!TOOLS.some((tool) => tool.name === params.name)) return failure(200, -32602, `Unknown tool: ${params.name}`, call.id);
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      try {
        const result = await callTool(env, params.name, args);
        return answer({
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          ...(params.name === 'upload_media' && { structuredContent: result }), // for the upload box
        });
      } catch (error) {
        if (!(error instanceof ToolError)) console.error('MCP tool failed', error);
        return answer({ isError: true, content: [{ type: 'text', text: error instanceof ToolError ? error.message : 'Нещо се обърка в сайта. Провери с list_articles, преди да опиташ пак.' }] });
      }
    }
    default:
      return failure(200, -32601, `Method not found: ${call.method}`, call.id);
  }
}
