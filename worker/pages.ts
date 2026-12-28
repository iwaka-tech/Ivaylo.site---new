import { SITE_NAME, SITE_URL, TAB_NAME } from '../site.config';
import { articleTitle, cleanPath, NOT_FOUND, pageMeta } from '../src/lib/meta';
import type { Env } from './env';

// Every page is the same index.html. This fills in its own title, description and image, which
// Google reads first and Facebook and Discord read only from here.

interface Article {
  id: string;
  title: string;
  content: string;
  category: string;
  media_url: string | null;
  media_type: string | null;
  created_at: string;
}

interface Head {
  status: 200 | 404;
  title: string;
  description: string;
  /** The page's address; missing when the page should not be in Google */
  url?: string;
  /** The title and description for sharing, when they are not the ones above */
  share?: { title: string; description: string; type?: string; image?: string };
  data?: object;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** The start of an article as plain text. */
function excerpt(html: string, max = 160): string {
  const text = html
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(p|h[1-6]|li|div|blockquote|pre|br|ul|ol)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, name: string) => {
      if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
      const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
}

const MEDIA: Record<string, string> = { video: 'Видео', image: 'Снимка', audio: 'Аудио' };

/** A picture for the article: its own, or a frame of its video (Cloudinary makes one from the same address). */
function picture({ media_url: url, media_type: type }: Article): string | undefined {
  if (!url) return undefined;
  if (type === 'image') return url;
  if (type === 'video' && /^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(url)) {
    return url.replace('/video/upload/', '/video/upload/so_1,c_fill,w_1200,h_630/').replace(/\.\w+$/, '.jpg');
  }
  return undefined;
}

function articleHead(article: Article): Head {
  const title = article.title.trim();
  const url = `${SITE_URL}/article/${encodeURIComponent(article.id)}`;
  const kind = MEDIA[article.media_type ?? ''];
  const description = excerpt(article.content ?? '') || `${kind ? `${kind} от` : 'От'} ${article.category === 'useful' ? 'хаковете' : 'тефтера'} на Иво: ${title}`;
  const image = picture(article);
  const time = Date.parse(`${article.created_at.replace(' ', 'T')}Z`);
  const date = Number.isNaN(time) ? undefined : new Date(time).toISOString();
  return {
    status: 200,
    title: articleTitle(title),
    description,
    url,
    share: { title, description, type: 'article', image },
    data: {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: title,
      description,
      url,
      mainEntityOfPage: url,
      inLanguage: 'bg',
      datePublished: date,
      author: { '@type': 'Person', name: 'Иво', url: SITE_URL },
      image,
      video: article.media_type === 'video' && image && date
        ? { '@type': 'VideoObject', name: title, description, thumbnailUrl: image, uploadDate: date, contentUrl: article.media_url }
        : undefined,
    },
  };
}

/** Tells Google the site's name. Without it Google may show the name of the domain above, "Cloudflare". */
const website = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: TAB_NAME,
  alternateName: [SITE_NAME, new URL(SITE_URL).host],
  url: `${SITE_URL}/`,
  inLanguage: 'bg',
};

const missing: Head = { status: 404, ...NOT_FOUND };

async function headFor(env: Env, pathname: string): Promise<Head> {
  const path = cleanPath(pathname);
  const meta = pageMeta(path);
  if (meta) {
    if (path === '/login' || path === '/admin') return { status: 200, ...meta };
    // The home page keeps its own sharing texts from index.html
    return { status: 200, ...meta, url: SITE_URL + path, share: path === '/' ? undefined : meta, data: path === '/' ? website : undefined };
  }
  const id = /^\/article\/([^/]+)$/.exec(path)?.[1];
  if (!id) return missing;
  let decoded: string;
  try { decoded = decodeURIComponent(id); } catch { return missing; }
  const article = await env.DB.prepare('SELECT id, title, content, category, media_url, media_type, created_at FROM articles WHERE id = ?').bind(decoded).first<Article>();
  return article ? articleHead(article) : missing;
}

export async function renderPage(env: Env, url: URL): Promise<Response> {
  // Without the visitor's headers, so the answer is always the whole file
  const file = await env.ASSETS.fetch(new URL('/', url));
  let head: Head;
  try {
    head = await headFor(env, url.pathname);
  } catch (error) {
    console.error('The page is served with the general title:', error);
    return file;
  }

  const set = (attribute: string, value: string | undefined) => ({
    element(element: Element) { if (value !== undefined) element.setAttribute(attribute, value); },
  });
  const share = head.share;
  const page = new HTMLRewriter()
    .on('title', { element(element) { element.setInnerContent(head.title); } })
    .on('meta[name="description"]', set('content', head.description))
    .on('meta[property="og:type"]', set('content', share?.type))
    .on('meta[property="og:title"]', set('content', share?.title))
    .on('meta[property="og:description"]', set('content', share?.description))
    .on('meta[property="og:image"]', set('content', share?.image))
    .on('meta[property="og:url"]', set('content', head.url))
    .on('head', {
      element(element) {
        element.append(head.url ? `<link rel="canonical" href="${head.url}" />` : '<meta name="robots" content="noindex" />', { html: true });
        if (head.data) {
          // An article can't close the script tag from inside
          element.append(`<script type="application/ld+json">${JSON.stringify(head.data).replace(/</g, '\\u003c')}</script>`, { html: true });
        }
      },
    })
    .transform(file);

  const headers = new Headers(page.headers);
  headers.delete('ETag'); // it belongs to the file, not to this page
  headers.set('Cache-Control', 'no-cache');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  return new Response(page.body, { status: head.status, headers });
}
