import { create } from 'zustand';

// The colours are in src/index.css, one [data-theme] block per id
export const themes = [
  { id: 'cosmos', name: 'Космос', light: false },
  { id: 'aurora', name: 'Аврора', light: false },
  { id: 'thrace', name: 'Тракия', light: false },
  { id: 'sunset', name: 'Залез', light: false },
  { id: 'terminal', name: 'Терминал', light: false },
  { id: 'day', name: 'Ден', light: true },
] as const;

export type Theme = (typeof themes)[number];

const KEY = 'theme'; // also read by the inline script in index.html

const saved = (): Theme => {
  let id: string | null = null;
  try { id = localStorage.getItem(KEY); } catch { /* storage is blocked */ }
  return themes.find((t) => t.id === id) ?? themes[0];
};

/** A colour of the current theme, for places that can't use CSS (canvas, WebGL). */
export const themeColor = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const syncBrowserColor = () =>
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor('--color-night'));

export const useTheme = create<{ theme: Theme; setTheme: (theme: Theme) => void }>((set) => ({
  theme: saved(),
  setTheme: (theme) => {
    document.documentElement.dataset.theme = theme.id;
    try { localStorage.setItem(KEY, theme.id); } catch { /* storage is blocked */ }
    syncBrowserColor();
    set({ theme });
  },
}));
