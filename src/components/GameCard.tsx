import React from 'react';
import { Link } from 'react-router-dom';
import type { Game } from '../games';

export const GameCard = ({ game: { id, title, desc, icon: Icon } }: { game: Game }) => (
  <Link to={`/games/${id}`} className="group card p-6 flex flex-col gap-3 transition-colors hover:border-ink/20">
    <span className="size-12 rounded-xl bg-raised flex items-center justify-center mb-2">
      <Icon size={22} className="text-cyan" />
    </span>
    <h3 className="font-display font-medium text-xl leading-snug tracking-tight group-hover:text-cyan transition-colors">{title}</h3>
    <p className="text-muted leading-relaxed">{desc}</p>
  </Link>
);
