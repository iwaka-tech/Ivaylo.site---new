import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { themes, useTheme } from '../lib/theme';

export const ThemePicker = () => {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative" data-no-force>
      <button
        ref={button}
        onClick={() => setOpen((v) => !v)}
        aria-label={`Тема: ${theme.name}`}
        aria-expanded={open}
        className="size-11 rounded-full flex items-center justify-center text-muted hover:text-ink transition-colors"
      >
        <Palette size={20} />
      </button>
      {open && (
        <div role="group" aria-label="Избор на тема" className="absolute right-0 top-full mt-2 w-56 card p-2 shadow-2xl">
          {themes.map((t) => (
            <button
              key={t.id}
              onClick={() => setTheme(t)}
              aria-pressed={t.id === theme.id}
              className="w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[15px] font-medium hover:bg-raised transition-colors"
            >
              {/* data-theme makes the swatch use that theme's own colours */}
              <span data-theme={t.id} aria-hidden className="h-7 w-12 shrink-0 rounded-lg bg-night border border-line flex items-center justify-center gap-1">
                <span className="size-2 rounded-full bg-cyan" />
                <span className="size-2 rounded-full bg-gold" />
                <span className="size-2 rounded-full bg-violet" />
              </span>
              <span className="flex-1">{t.name}</span>
              {t.id === theme.id && <Check size={16} className="text-cyan" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
