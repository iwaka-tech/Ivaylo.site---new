import { WORDS } from './words';

export const LENGTH = 5;
export const TRIES = 6;
export type Mark = 'right' | 'near' | 'wrong';

/** Marks a guess. A repeated letter is "near" only as many times as the word still has it. */
export function check(guess: string, word: string): Mark[] {
  const marks: Mark[] = [...guess].map((letter, i) => (letter === word[i] ? 'right' : 'wrong'));
  const left = [...word].filter((_, i) => marks[i] !== 'right');
  [...guess].forEach((letter, i) => {
    const at = marks[i] === 'right' ? -1 : left.indexOf(letter);
    if (at >= 0) { marks[i] = 'near'; left.splice(at, 1); }
  });
  return marks;
}

/** The number of the day in the visitor's own calendar. */
export const dayNumber = (now = new Date()) =>
  Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 11, 24)) / 86_400_000) + 1;

export const wordOfDay = (day: number) => WORDS[(((day - 1) % WORDS.length) + WORDS.length) % WORDS.length];
