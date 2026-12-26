import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, FileText } from 'lucide-react';
import { Article, excerpt, fetchArticles, formatDate } from '../lib/articles';
import { ArticleCard, ArticleCover } from './ArticleCard';
import { Footer } from './Footer';

interface Props {
  category: string;
  eyebrow: string;
  title: string;
  tags: string[];
  emptyText: string;
  perPage?: number;
}

export function ArticleListPage({ category, eyebrow, title, tags, emptyText, perPage = 9 }: Props) {
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [tag, setTag] = useState<string | null>(null);

  useEffect(() => {
    fetchArticles(category).then(setArticles).catch(() => { setArticles([]); setError(true); });
  }, [category]);

  const filtered = useMemo(() => (articles ?? []).filter((a) => !tag || a.tag === tag), [articles, tag]);
  // On the first unfiltered page the newest article gets the big featured slot
  const showFeatured = page === 1 && !tag && filtered.length > 0;
  const featured = showFeatured ? filtered[0] : null;
  const rest = showFeatured ? filtered.slice(1) : filtered;
  const totalPages = Math.max(1, Math.ceil(rest.length / perPage));
  const pageItems = rest.slice((page - 1) * perPage, page * perPage);

  const go = (n: number) => { setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const pick = (t: string | null) => { setTag(t); setPage(1); };

  const chip = (active: boolean) =>
    `px-3.5 py-2 rounded-full font-mono text-xs font-medium uppercase tracking-[0.08em] border transition-colors ${
      active ? 'bg-ink text-night border-ink' : 'bg-surface border-line text-muted hover:text-ink hover:border-ink/20'
    }`;

  return (
    <div className="bg-night min-h-screen flex flex-col">
      <main className="flex-1 mx-auto w-full max-w-7xl px-5 md:px-10 pt-28 md:pt-36 pb-20">
        <motion.header initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5 mb-10 md:mb-12">
          <span className="eyebrow">
            {eyebrow}
            {articles && articles.length > 0 && ` · ${articles.length} ${articles.length === 1 ? 'статия' : 'статии'}`}
          </span>
          <h1 className={`font-display font-semibold tracking-[-0.03em] max-w-4xl ${title.length > 60 ? 'text-2xl md:text-4xl leading-[1.2]' : 'text-4xl md:text-[64px] leading-[1.06]'}`}>{title}</h1>
          <div className="flex flex-wrap gap-2.5 pt-1" role="group" aria-label="Филтър по категория">
            <button className={chip(tag === null)} onClick={() => pick(null)} aria-pressed={tag === null}>Всички</button>
            {tags.map((t) => (
              <button key={t} className={chip(tag === t)} onClick={() => pick(t)} aria-pressed={tag === t}>{t}</button>
            ))}
          </div>
        </motion.header>

        {articles === null ? (
          <div className="grid md:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => <div key={i} className="card h-80 animate-pulse" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="card rounded-3xl text-center py-20">
            <FileText className="mx-auto text-faint mb-4" size={44} />
            <p className="text-muted">{error ? 'Нещо се обърка при зареждането. Опитай пак след малко.' : emptyText}</p>
          </div>
        ) : (
          <>
            {featured && (
              <Link to={`/article/${featured.id}`} className="group card rounded-3xl overflow-hidden grid md:grid-cols-2 mb-5 hover:border-ink/20 transition-colors">
                <div className="aspect-[16/9] md:aspect-auto md:min-h-[360px] overflow-hidden">
                  <ArticleCover article={featured} />
                </div>
                <div className="flex flex-col justify-center gap-4 p-7 md:p-12">
                  <span className="eyebrow">Най-ново · {featured.tag || 'Други'} · {formatDate(featured.created_at)}</span>
                  <h2 className="font-display font-semibold text-2xl md:text-[40px] leading-[1.12] tracking-tight group-hover:text-cyan transition-colors">
                    {featured.title}
                  </h2>
                  <p className="text-muted text-lg leading-relaxed line-clamp-3">{excerpt(featured.content, 220)}</p>
                  <span className="inline-flex items-center gap-2 text-cyan font-medium">
                    Прочети статията <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            )}

            {pageItems.length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {pageItems.map((a, i) => (
                  <motion.div key={a.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                    <ArticleCard article={a} />
                  </motion.div>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <nav className="flex justify-center gap-2 mt-14" aria-label="Страници">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    onClick={() => go(n)}
                    aria-current={n === page ? 'page' : undefined}
                    className={`size-11 rounded-xl font-medium border transition-colors ${
                      n === page ? 'bg-ink text-night border-ink' : 'bg-surface border-line text-muted hover:text-ink'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </nav>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
