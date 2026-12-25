import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Delete, Shuffle } from 'lucide-react';
import { SITE_URL } from '../../site.config';
import { load, save } from './ui';
import { check, dayNumber, LENGTH, TRIES, wordOfDay, type Mark } from './word-logic';
import { WORDS } from './words';

const ROWS = ['явертъуиопч', 'асдфгхйклшщ', 'зьцжбнмю'];
// The same keys on a Latin layout (Bulgarian phonetic)
const LATIN = Object.fromEntries([...'qwertyuiop`asdfghjkl[]zxcvbnm\\'].map((key, i) => [key, ROWS.join('')[i]]));
const LETTERS = new Set(ROWS.join(''));

const tone: Record<Mark, string> = {
  right: 'bg-cyan border-cyan text-night',
  near: 'bg-gold border-gold text-night',
  wrong: 'bg-raised border-raised text-muted',
};
const spoken: Record<Mark, string> = { right: 'на място', near: 'на друго място', wrong: 'няма я' };
const emoji: Record<Mark, string> = { right: '🟩', near: '🟨', wrong: '⬛' };

interface Saved { day: number; guesses: string[] }
const savedGuesses = (day: number) => {
  const saved = load<Saved>('word');
  return saved?.day === day && Array.isArray(saved.guesses) ? saved.guesses : [];
};

export default function Word() {
  const [day] = useState(() => dayNumber());
  const [practice, setPractice] = useState<string | null>(null); // a random word instead of today's
  const [guesses, setGuesses] = useState<string[]>(() => savedGuesses(day));
  const [typed, setTyped] = useState('');
  const [message, setMessage] = useState('');

  const word = practice ?? wordOfDay(day);
  const solved = guesses.includes(word);
  const finished = solved || guesses.length >= TRIES;
  const marks = useMemo(() => guesses.map((g) => check(g, word)), [guesses, word]);

  const press = useCallback((key: string) => {
    if (finished) return;
    setMessage('');
    if (key === 'Backspace') return setTyped((t) => t.slice(0, -1));
    if (key !== 'Enter') return setTyped((t) => (t.length < LENGTH ? t + key : t));
    if (typed.length < LENGTH) return setMessage('Трябват пет букви.');
    if (guesses.includes(typed)) return setMessage('Тази дума вече я пробва.');
    const next = [...guesses, typed];
    setGuesses(next);
    setTyped('');
    if (!practice) save('word', { day, guesses: next } satisfies Saved);
  }, [finished, typed, guesses, practice, day]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const letter = LETTERS.has(key) ? key : LATIN[key];
      if (letter) press(letter);
      else if (e.key === 'Backspace') press('Backspace');
      // Enter on a focused button must still click it
      else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button, a')) press('Enter');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  const known = useMemo(() => {
    const best: Record<string, Mark> = {};
    const rank = { wrong: 0, near: 1, right: 2 };
    guesses.forEach((g, row) => [...g].forEach((letter, i) => {
      const mark = marks[row][i];
      if (!(letter in best) || rank[mark] > rank[best[letter]]) best[letter] = mark;
    }));
    return best;
  }, [guesses, marks]);

  const startPractice = () => {
    const others = WORDS.filter((w) => w !== word && w !== wordOfDay(day));
    setPractice(others[Math.floor(Math.random() * others.length)]);
    setGuesses([]);
    setTyped('');
    setMessage('');
  };
  const backToDaily = () => {
    setPractice(null);
    setGuesses(savedGuesses(day));
    setTyped('');
    setMessage('');
  };
  const copy = async () => {
    const grid = marks.map((row) => row.map((m) => emoji[m]).join('')).join('\n');
    try {
      await navigator.clipboard.writeText(`Дума на деня ${day}: ${solved ? guesses.length : 'X'}/${TRIES}\n${grid}\n${SITE_URL}/games/word`);
      setMessage('Резултатът е копиран.');
    } catch {
      setMessage('Браузърът не позволи копиране.');
    }
  };

  const keyClass = 'h-12 sm:h-13 min-w-0 rounded-lg border font-medium text-lg flex items-center justify-center transition-colors';
  return (
    <div className="mx-auto max-w-[560px]">
      <div className="flex items-center justify-between gap-4 mb-4">
        <p className="font-medium">{practice ? 'Упражнение' : `Дума № ${day}`}</p>
        <div className="flex gap-4 text-sm text-muted">
          <span className="flex items-center gap-2"><span className="size-3 rounded bg-cyan" /> на място</span>
          <span className="flex items-center gap-2"><span className="size-3 rounded bg-gold" /> на друго място</span>
        </div>
      </div>

      <div className="mx-auto w-[min(100%,300px)] grid gap-1.5">
        {Array.from({ length: TRIES }, (_, row) => {
          const letters = guesses[row] ?? (row === guesses.length ? typed : '');
          return (
            <div key={row} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: LENGTH }, (_, i) => {
                const mark = marks[row]?.[i];
                return (
                  <div key={i} aria-label={mark ? `${letters[i]}, ${spoken[mark]}` : letters[i]} role={letters[i] ? 'img' : undefined}
                    className={`aspect-square rounded-xl border-2 flex items-center justify-center text-2xl font-semibold uppercase ${
                      mark ? tone[mark] : letters[i] ? 'border-faint' : 'border-line'
                    }`}>
                    {letters[i] && <span key={letters[i]} className="game-pop">{letters[i]}</span>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <p role="status" className="min-h-7 my-3 text-center">
        {message || (solved ? `Позна я с ${guesses.length} ${guesses.length === 1 ? 'опит' : 'опита'}.` : finished ? `Думата беше „${word}“.` : '')}
      </p>

      {finished ? (
        <div className="flex flex-wrap justify-center gap-3">
          {!practice && (
            <button onClick={copy} className="inline-flex items-center gap-2 rounded-full bg-cyan text-night font-medium px-5 py-3 hover:brightness-110 transition">
              <Copy size={16} /> Копирай резултата
            </button>
          )}
          <button onClick={startPractice} className="inline-flex items-center gap-2 rounded-full border border-line font-medium px-5 py-3 hover:border-ink/25 transition-colors">
            <Shuffle size={16} /> Друга дума
          </button>
          {practice && (
            <button onClick={backToDaily} className="rounded-full border border-line font-medium px-5 py-3 hover:border-ink/25 transition-colors">Към думата на деня</button>
          )}
        </div>
      ) : (
        <div className="grid gap-1.5">
          {ROWS.map((letters, row) => (
            <div key={letters} className="flex gap-1 sm:gap-1.5">
              {row === 2 && <button onClick={() => press('Enter')} className={`${keyClass} flex-[1.8] bg-ink text-night border-ink text-sm`}>Готово</button>}
              {[...letters].map((letter) => (
                <button key={letter} onClick={() => press(letter)} aria-label={known[letter] ? `${letter}, ${spoken[known[letter]]}` : letter}
                  className={`${keyClass} flex-1 uppercase ${known[letter] ? `${tone[known[letter]]} ${known[letter] === 'wrong' ? 'opacity-50' : ''}` : 'bg-surface border-line hover:border-ink/25'}`}>
                  {letter}
                </button>
              ))}
              {row === 2 && <button onClick={() => press('Backspace')} aria-label="Изтрий буква" className={`${keyClass} flex-[1.4] bg-surface border-line`}><Delete size={20} /></button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
