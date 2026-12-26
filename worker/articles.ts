import type { Env } from './env';

const MEDIA_TYPES = ['image', 'audio', 'video'];

export interface ArticleInput {
  title: string;
  content: string;
  category: string;
  tag: string | null;
  media_url: string | null;
  media_type: string | null;
}

/** Checks an article sent by the admin. Returns an error message or the clean values. */
export const parseArticle = (data: Record<string, any>): ArticleInput | string => {
  const { title, content, category, tag, media_url, media_type } = data;
  if (typeof title !== 'string' || !title.trim()) return 'Липсва заглавие.';
  if (typeof content !== 'string') return 'Липсва съдържание.';
  if (typeof category !== 'string' || !category) return 'Липсва категория.';
  if (media_url != null && (typeof media_url !== 'string' || !media_url.startsWith('https://res.cloudinary.com/') || !MEDIA_TYPES.includes(media_type))) {
    return 'Невалиден файл.';
  }
  return { title, content, category, tag: typeof tag === 'string' && tag ? tag : null, media_url: media_url ?? null, media_type: media_url ? media_type : null };
};

/** Publishes an article and returns its id. */
export const addArticle = async (env: Env, a: ArticleInput): Promise<string> => {
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO articles (id, title, content, category, tag, media_url, media_type) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, a.title, a.content, a.category, a.tag, a.media_url, a.media_type).run();
  return id;
};

/** Without a new file the current one stays. Returns false when there is no such article. */
export const changeArticle = async (env: Env, id: string, a: ArticleInput): Promise<boolean> => {
  const { meta } = await env.DB.prepare(
    `UPDATE articles SET title = ?1, content = ?2, category = ?3, tag = ?4,
       media_type = CASE WHEN ?5 IS NULL THEN media_type ELSE ?6 END, media_url = COALESCE(?5, media_url) WHERE id = ?7`)
    .bind(a.title, a.content, a.category, a.tag, a.media_url, a.media_type, id).run();
  return meta.changes > 0;
};
