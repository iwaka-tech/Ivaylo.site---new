import React, { useCallback, useEffect, useRef, useState } from 'react';
import { addTile, canMove, move, SIZE, type Direction, type Tile } from './merge-logic';
import { Hud, Overlay, useBest } from './ui';

const BODIES = ['✨', '☄️', '🌑', '🌍', '🪐', '☀️', '💫', '💥', '🌀', '🌌', '🕳️'];
const NAMES = ['Прах', 'Комета', 'Луна', 'Планета', 'Газов гигант', 'Слънце', 'Двойна звезда', 'Свръхнова', 'Мъглявина', 'Галактика', 'Черна дупка'];
const KEYS: Record<string, Direction> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
};
const level = (value: number) => Math.min(Math.log2(value) - 1, BODIES.length - 1);

const newGame = () => ({ tiles: addTile(addTile([])), score: 0, continued: false });

export default function Merge() {
  const [game, setGame] = useState(newGame);
  const [best, submit] = useBest('merge');
  const { tiles, score, continued } = game;
  const top = Math.max(...tiles.map((t) => t.value));
  const won = top >= 2048 && !continued;
  const lost = !canMove(tiles);
  const stopped = won || lost;

  useEffect(() => { if (score) submit(score); }, [score, submit]);

  const play = useCallback((direction: Direction) => {
    setGame((old) => {
      const next = move(old.tiles, direction);
      return next.moved ? { ...old, tiles: addTile(next.tiles), score: old.score + next.gained } : old;
    });
  }, []);

  useEffect(() => {
    if (stopped) return;
    const onKey = (e: KeyboardEvent) => {
      const direction = KEYS[e.code];
      if (!direction || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      play(direction);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stopped, play]);

  const from = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (stopped) return;
    from.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!from.current) return;
    const dx = e.clientX - from.current.x, dy = e.clientY - from.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    from.current = null; // one move per swipe
    play(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };
  const onUp = () => { from.current = null; };

  return (
    <div className="mx-auto max-w-[480px]">
      <Hud stats={[['Точки', score], ['Рекорд', best ?? 0]]} onRestart={() => setGame(newGame())} />
      <div className="relative card p-1.5 touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="relative aspect-square">
          {Array.from({ length: SIZE * SIZE }, (_, i) => (
            <div key={i} aria-hidden className="absolute size-1/4 p-1.5" style={{ left: `${(i % SIZE) * 25}%`, top: `${Math.floor(i / SIZE) * 25}%` }}>
              <div className="size-full rounded-xl bg-night" />
            </div>
          ))}
          {tiles.map((t) => (
            <div key={t.id} className="absolute left-0 top-0 size-1/4 p-1.5 transition-transform duration-150 ease-out motion-reduce:transition-none"
              style={{ transform: `translate(${t.x * 100}%, ${t.y * 100}%)` }}>
              {/* The key restarts the animation when the tile grows */}
              <div key={t.value} title={NAMES[level(t.value)]}
                className="game-pop size-full rounded-xl flex flex-col items-center justify-center gap-0.5"
                style={{ background: `color-mix(in oklab, var(--color-violet) ${level(t.value) * 7}%, var(--color-raised))` }}>
                <span className="text-3xl sm:text-4xl leading-none" aria-hidden>{BODIES[level(t.value)]}</span>
                <span className="text-sm font-semibold tabular-nums text-ink">{t.value}</span>
              </div>
            </div>
          ))}
        </div>
        {won && <Overlay title="Черна дупка!" text="Стигна до 2048. Можеш да продължиш за повече точки." action="Продължи" onAction={() => setGame((g) => ({ ...g, continued: true }))} />}
        {lost && <Overlay title="Няма повече ходове" text={`${score} точки, най-голямо тяло: ${NAMES[level(top)].toLowerCase()}.`} action="Още веднъж" onAction={() => setGame(newGame())} />}
      </div>
    </div>
  );
}
