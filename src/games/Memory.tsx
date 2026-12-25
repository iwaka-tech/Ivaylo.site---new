import React, { useEffect, useState } from 'react';
import { Hud, Overlay, useBest } from './ui';

const TREASURES = [
  ['🏺', 'амфора'], ['👑', 'венец'], ['🐎', 'кон'], ['🌹', 'роза'], ['🍇', 'грозде'], ['🛡️', 'щит'], ['🏹', 'лък'], ['🔥', 'огън'],
];

const shuffled = () => {
  const cards = TREASURES.flatMap((_, i) => [i, i]);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
};
const newGame = () => ({ cards: shuffled(), open: [] as number[], found: [] as number[], moves: 0 });

export default function Memory() {
  const [game, setGame] = useState(newGame);
  const [best, submit] = useBest('memory', true);
  const { cards, open, found, moves } = game;
  const done = found.length === TREASURES.length;

  useEffect(() => { if (done) submit(moves); }, [done, moves, submit]);

  // Two different cards stay visible for a moment, or until the next click
  useEffect(() => {
    if (open.length < 2) return;
    const timer = setTimeout(() => setGame((g) => ({ ...g, open: [] })), 900);
    return () => clearTimeout(timer);
  }, [open]);

  const flip = (index: number) => setGame((g) => {
    if (g.found.includes(g.cards[index]) || g.open.includes(index)) return g;
    if (g.open.length !== 1) return { ...g, open: [index] };
    const match = g.cards[g.open[0]] === g.cards[index];
    return { ...g, moves: g.moves + 1, open: match ? [] : [...g.open, index], found: match ? [...g.found, g.cards[index]] : g.found };
  });

  return (
    <div className="mx-auto max-w-[520px]">
      <Hud stats={[['Ходове', moves], ['Двойки', `${found.length}/${TREASURES.length}`], ['Рекорд', best ?? '–']]} onRestart={() => setGame(newGame())} />
      <div className="relative rounded-[20px]">
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {cards.map((treasure, i) => {
            const matched = found.includes(treasure);
            const shown = matched || open.includes(i);
            const [symbol, name] = TREASURES[treasure];
            return (
              <button key={i} onClick={() => flip(i)} aria-label={`Карта ${i + 1}: ${shown ? name : 'затворена'}`}
                className={`aspect-square rounded-2xl border flex items-center justify-center text-4xl sm:text-5xl transition-colors ${
                  matched ? 'bg-cyan/15 border-cyan/60' : shown ? 'bg-raised border-ink/30' : 'bg-surface border-line hover:border-ink/25'
                }`}>
                {shown ? <span key="open" className="game-pop" aria-hidden>{symbol}</span> : <span aria-hidden className="size-3 rotate-45 border-2 border-gold/60" />}
              </button>
            );
          })}
        </div>
        {done && <Overlay title={`Готово за ${moves} хода`} text={moves === best ? 'Това е рекордът ти.' : `Рекордът ти е ${best}.`} action="Още веднъж" onAction={() => setGame(newGame())} />}
      </div>
    </div>
  );
}
