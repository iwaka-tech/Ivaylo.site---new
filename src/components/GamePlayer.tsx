import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, LoaderCircle, Maximize, Minimize, X } from 'lucide-react';
import type { ExternalGame } from '../games/external';
import { useTheme } from '../lib/theme';

const SLOW_MS = 12_000;
const PIECES_KEY = 'pieceSet';
const pieceSets = [
  { id: 'cburnett', name: 'Класически' },
  { id: 'merida', name: 'Merida' },
  { id: 'pixel', name: 'Пикселни' },
  { id: 'horsey', name: 'Horsey' },
  { id: 'anarcandy', name: 'Anarcandy' },
];

const savedPieces = () => {
  let id: string | null = null;
  try { id = localStorage.getItem(PIECES_KEY); } catch { /* storage is blocked */ }
  return pieceSets.some((p) => p.id === id) ? id! : pieceSets[0].id;
};

const SourceLink = ({ url, className }: { url: string; className: string }) => (
  <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
    <ExternalLink size={16} className="shrink-0" /> Отвори в сайта на играта
  </a>
);

/** One loaded address. Its key is the address, so a new one always starts with a new iframe. */
const Frame = ({ game, src, fullscreen }: { game: ExternalGame; src: string; fullscreen: boolean }) => {
  const [state, setState] = useState<'loading' | 'slow' | 'ready'>('loading');

  // iframes don't report failures reliably, so a long wait is the only sign
  useEffect(() => {
    const timer = setTimeout(() => setState((s) => (s === 'loading' ? 'slow' : s)), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  const [w, h] = game.aspectRatio.split('/').map(Number);
  const fits = game.provider === 'Lichess'; // a board keeps its shape, a game takes all the space
  return (
    <>
      {/* Above the frame and not over it, so the game's own notices are never covered */}
      <div role="status" className="min-h-6 text-sm text-muted">
        {state === 'loading' && <span className="flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" /> Зарежда се…</span>}
        {state === 'slow' && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Играта не се зареди за 12 секунди.
            <SourceLink url={game.sourceUrl} className="inline-flex items-center gap-1.5 text-cyan font-medium underline" />
          </span>
        )}
      </div>
      <iframe
        src={src}
        title={game.title}
        allow="fullscreen; autoplay"
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-pointer-lock"
        onLoad={() => setState('ready')}
        className={`block mx-auto border-0 rounded-xl bg-night ${
          fullscreen && !fits ? 'w-full flex-1 min-h-0' : `w-full ${fits ? '' : 'min-h-[70vh] md:min-h-0'}`
        }`}
        style={fullscreen
          ? fits ? { aspectRatio: game.aspectRatio, width: `min(100%, calc((100vh - 11.5rem) * ${w / h}))` } : undefined
          : { aspectRatio: game.aspectRatio, maxWidth: game.maxWidth }}
      />
    </>
  );
};

export const GamePlayer = ({ game, onClose }: { game: ExternalGame; onClose: () => void }) => {
  const root = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [pieces, setPieces] = useState(savedPieces);
  const light = useTheme((state) => state.theme.light);
  const isLichess = game.provider === 'Lichess';

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    root.current?.scrollIntoView({ block: 'start' });
  }, [game.id]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  let src = game.embedUrl;
  if (isLichess) {
    const url = new URL(src);
    url.searchParams.set('bg', light ? 'light' : 'dark');
    url.searchParams.set('pieceSet', pieces);
    src = url.href;
  }

  const choosePieces = (id: string) => {
    setPieces(id);
    try { localStorage.setItem(PIECES_KEY, id); } catch { /* storage is blocked */ }
  };
  const toggleFullscreen = () => {
    const change = fullscreen ? document.exitFullscreen() : root.current?.requestFullscreen();
    change?.catch(() => { /* the browser refused; the game stays in the page */ });
  };

  const button = 'inline-flex items-center gap-2 rounded-full border border-line px-4 py-2.5 text-[15px] font-medium hover:border-ink/25 transition-colors';
  return (
    <section
      ref={root}
      aria-label={`Плейър: ${game.title}`}
      className={`bg-surface flex flex-col gap-3 p-3 md:p-5 ${
        fullscreen ? 'h-full overflow-auto' : 'mx-auto w-full max-w-4xl mb-6 rounded-[20px] border border-line scroll-mt-20 md:scroll-mt-24'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 ref={heading} tabIndex={-1} className="mr-auto py-1 outline-none font-display font-medium text-xl tracking-tight">{game.title}</h3>
        {/* iPhones have no fullscreen for elements */}
        {document.fullscreenEnabled && (
          <button onClick={toggleFullscreen} className={button}>
            {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />} {fullscreen ? 'Изход от цял екран' : 'Цял екран'}
          </button>
        )}
        <button onClick={onClose} className={button}><X size={16} /> Затвори</button>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px]">
        <SourceLink url={game.sourceUrl} className="inline-flex items-center gap-2 text-cyan font-medium hover:text-ink transition-colors" />
        {isLichess && (
          <label className="flex items-center gap-2 text-muted">
            Фигури
            <select value={pieces} onChange={(e) => choosePieces(e.target.value)} className="rounded-lg border border-line bg-raised text-ink px-2.5 py-1.5">
              {pieceSets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
      </div>
      <Frame key={src} game={game} src={src} fullscreen={fullscreen} />
    </section>
  );
};
