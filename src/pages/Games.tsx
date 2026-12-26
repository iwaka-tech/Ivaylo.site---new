import React, { Suspense, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { TAB_NAME } from '../../site.config';
import { ExternalGames } from '../components/ExternalGames';
import { Footer } from '../components/Footer';
import { GameCard } from '../components/GameCard';
import { games } from '../games';
import { NotFound } from './NotFound';

export const Games = () => {
  const { id } = useParams();
  const game = games.find((g) => g.id === id);
  const missing = !!id && !game;

  useEffect(() => {
    if (missing) return;
    const before = document.title;
    document.title = `${game?.title ?? 'IvoStation'} | ${TAB_NAME}`;
    window.scrollTo(0, 0);
    return () => { document.title = before; };
  }, [game, missing]);

  if (missing) return <NotFound />;

  return (
    <div className="bg-night min-h-screen flex flex-col">
      <main className={`flex-1 mx-auto w-full px-5 md:px-10 pb-20 ${game ? 'max-w-4xl pt-22 md:pt-28' : 'max-w-7xl pt-28 md:pt-36'}`}>
        {game ? (
          <>
            <Link to="/games" className="inline-flex items-center gap-2 text-muted hover:text-ink transition-colors mb-4">
              <ArrowLeft size={18} /> Всички игри
            </Link>
            <h1 className="font-display font-semibold text-2xl md:text-4xl leading-tight tracking-tight mb-5">{game.title}</h1>
            <Suspense fallback={<div className="card h-96 animate-pulse" />}>
              <game.Play key={game.id} />
            </Suspense>
            <p className="text-muted leading-relaxed mt-6 max-w-2xl">{game.help}</p>
          </>
        ) : (
          <>
            <header className="flex flex-col gap-5 mb-10 md:mb-12">
              <span className="eyebrow">IvoStation</span>
              <h1 className="font-display font-semibold text-4xl md:text-[64px] leading-[1.06] tracking-[-0.03em] max-w-4xl">Поцъкай си нещичко :))</h1>
              <p className="text-muted text-lg">Няколко мини-игри, направени за сайта, и още от iDev.Games и Lichess.</p>
            </header>
            <h2 className="font-display font-medium text-2xl tracking-tight mb-6">Направени тук</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {games.map((g) => <GameCard key={g.id} game={g} />)}
            </div>
            <p className="text-muted text-sm mt-4">Рекордите в тези игри се пазят само в твоя браузър.</p>
            <ExternalGames />
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};
