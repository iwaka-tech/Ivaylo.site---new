export interface Article {
  id: string;
  title: string;
  content: string;
  category: string;
  tag: string | null;
  media_url: string | null;
  media_type: string | null;
  created_at: string;
}

/** Plain-text excerpt from the stored article HTML (no HTML injected into lists). */
export function excerpt(html: string, max = 180): string {
  const doc = new DOMParser().parseFromString((html || '').replace(/<(\/(p|h[1-6]|li|div|blockquote|pre)|br\s*\/?)>/gi, '$& '), 'text/html');
  const text = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text;
}

export const formatDate = (d: string) => new Date(d).toLocaleDateString('bg-BG');

export async function fetchArticles(category?: string): Promise<Article[]> {
  const res = await fetch(category ? `/api/articles?category=${encodeURIComponent(category)}` : '/api/articles');
  if (!res.ok) throw new Error('Неуспешно зареждане на статиите');
  return res.json();
}
