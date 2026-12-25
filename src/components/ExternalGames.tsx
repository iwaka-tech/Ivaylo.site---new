import React, { useRef, useState } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { externalGames } from '../games/external';
import { GamePlayer } from './GamePlayer';

const providers = [...new Set(externalGames.map((g) => g.provider))];

// Optional extras for a provider's section
const about: Record<string, { title: string; link?: { label: string; url: string } }> = {
  'iDev.Games': { title: 'Игри от iDev.Games' },
  Lichess: { title: 'Шах от Lichess', link: { label: 'Играй шах', url: 'https://lichess.org' } },
};

/** Games from other sites, grouped by site. At most one is loaded at a time. */
export const ExternalGames = () => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const active = externalGames.find((g) => g.id === activeId);

  const close = () => {
    setActiveId(null);
    if (activeId) buttons.current.get(activeId)?.focus();
  };

  return providers.map((provider) => {
    const { title, link } = about[provider] ?? { title: provider };
    return (
      <section key={provider} className="mt-14 md:mt-16">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="font-display font-medium text-2xl tracking-tight">{title}</h2>
          {link && (
            <a href={link.url} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-2.5 text-[15px] font-medium hover:border-ink/25 transition-colors">
              {link.label} <ArrowUpRight size={16} />
            </a>
          )}
        </div>
        {active?.provider === provider && <GamePlayer game={active} onClose={close} />}
        <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {externalGames.filter((g) => g.provider === provider).map((g) => (
            <li key={g.id} className={`card p-6 flex flex-col gap-3 ${g.id === activeId ? 'border-cyan/60' : ''}`}>
              <h3 className="font-display font-medium text-xl leading-snug tracking-tight">{g.title}</h3>
              <p className="text-muted leading-relaxed">{g.description}</p>
              <button
                ref={(el) => { if (el) buttons.current.set(g.id, el); else buttons.current.delete(g.id); }}
                onClick={() => setActiveId(g.id)}
                aria-label={`${g.action ?? 'Играй'}: ${g.title}`}
                aria-pressed={g.id === activeId}
                className="mt-auto self-start inline-flex items-center gap-2 rounded-full bg-cyan text-night font-medium px-5 py-2.5 hover:brightness-110 transition"
              >
                <Play size={16} /> {g.action ?? 'Играй'}
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  });
};
