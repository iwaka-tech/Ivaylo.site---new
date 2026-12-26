import React, { useCallback, useState } from 'react';
import { RotateCcw } from 'lucide-react';

/** Reads a saved value; anything missing or broken gives null. */
export function load<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(`game:${key}`) ?? 'null'); } catch { return null; }
}

export function save(key: string, value: unknown) {
  try { localStorage.setItem(`game:${key}`, JSON.stringify(value)); } catch { /* storage is blocked */ }
}

/** The best result in this browser. `submit` keeps the better one. */
export function useBest(id: string, lowerIsBetter = false) {
  const [best, setBest] = useState<number | null>(() => {
    const value = load<unknown>(`best:${id}`);
    return typeof value === 'number' ? value : null;
  });
  const submit = useCallback((score: number) => {
    setBest((old) => {
      if (old !== null && (lowerIsBetter ? score >= old : score <= old)) return old;
      save(`best:${id}`, score);
      return score;
    });
  }, [id, lowerIsBetter]);
  return [best, submit] as const;
}

export const Hud = ({ stats, onRestart, restartLabel = 'Отначало' }: {
  stats: [label: string, value: React.ReactNode][];
  onRestart?: () => void;
  restartLabel?: string;
}) => (
  <div className="flex items-center gap-4 sm:gap-6 mb-4">
    {stats.map(([label, value]) => (
      <div key={label} className="flex flex-col">
        <span className="text-sm text-muted">{label}</span>
        <span className="font-display font-medium text-xl tabular-nums">{value}</span>
      </div>
    ))}
    {onRestart && (
      <button onClick={onRestart} className="ml-auto inline-flex items-center gap-2 rounded-full border border-line px-3 sm:px-4 py-2.5 text-[15px] font-medium hover:border-ink/25 transition-colors">
        <RotateCcw size={16} /> {restartLabel}
      </button>
    )}
  </div>
);

/** Covers the board before the start and after the end of a game. */
export const Overlay = ({ title, text, action, onAction }: { title: string; text?: string; action: string; onAction: () => void }) => (
  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 text-center bg-night/80 rounded-[inherit]">
    <p role="status" className="font-display font-medium text-2xl max-w-lg">{title}</p>
    {text && <p className="text-muted max-w-sm">{text}</p>}
    <button autoFocus onClick={onAction} className="mt-2 rounded-full bg-cyan text-night font-medium px-6 py-3 hover:brightness-110 transition">
      {action}
    </button>
  </div>
);
