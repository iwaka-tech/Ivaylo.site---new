import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Music, Play } from 'lucide-react';
import { Article, excerpt, formatDate } from '../lib/articles';

export function ArticleCover({ article, className = '' }: { article: Article; className?: string }) {
  if (article.media_url && article.media_type === 'image') {
    return (
      <img
        src={article.media_url}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03] ${className}`}
      />
    );
  }
  const Icon = article.media_type === 'audio' ? Music : article.media_type === 'video' ? Play : null;
  return (
    <div className={`w-full h-full cover-fallback flex items-center justify-center ${className}`}>
      {Icon && <Icon size={44} className="text-white/60" />}
    </div>
  );
}

export function ArticleCard({ article }: { article: Article }) {
  return (
    <Link
      to={`/article/${article.id}`}
      className="group card overflow-hidden flex flex-col h-full transition-colors hover:border-white/20"
    >
      <div className="aspect-[16/8] overflow-hidden bg-raised">
        <ArticleCover article={article} />
      </div>
      <div className="flex flex-col gap-3 p-6 flex-1">
        <span className="eyebrow">
          {article.tag || 'Други'} · {formatDate(article.created_at)}
        </span>
        <h3 className="font-display font-medium text-xl leading-snug tracking-tight text-ink group-hover:text-cyan transition-colors">
          {article.title}
        </h3>
        <p className="text-muted leading-relaxed line-clamp-2">{excerpt(article.content, 140)}</p>
        <span className="mt-auto pt-1 inline-flex items-center gap-2 text-cyan text-sm font-medium">
          Прочети <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}
