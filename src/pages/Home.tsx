import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, MessageSquare, Instagram, Facebook, MousePointer2 } from 'lucide-react';
import { Article, fetchArticles } from '../lib/articles';
import { ArticleCard } from '../components/ArticleCard';
import { GameCard } from '../components/GameCard';
import { games } from '../games';
import { useChatStore } from '../store/useChatStore';
import { DISCORD_URL } from '../components/Navbar';
import { Footer } from '../components/Footer';

// The 3D scene is heavy (three.js) — load it after the page content.
const CosmicCanvas = lazy(() => import('../components/CosmicCanvas').then((m) => ({ default: m.CosmicCanvas })));

const contacts = [
  { name: 'Discord', desc: 'Чат, игри, тракийска тематика и ботът Асарий', url: DISCORD_URL, icon: MessageSquare },
  { name: 'Instagram · @phamtombyte', desc: 'Пиши ми — връщам последване', url: 'https://www.instagram.com/phamtombyte', icon: Instagram },
  { name: 'Facebook', desc: 'Коментари под статии и предложения за нови', url: 'https://www.facebook.com/profile.php?id=61575640421413&locale=bg_BG', icon: Facebook },
];

function SectionHead({ eyebrow, title, link }: { eyebrow: string; title: string; link?: { to: string; label: string } }) {
  return (
    <div className="flex items-end justify-between gap-6 mb-8 md:mb-10">
      <div className="flex flex-col gap-3">
        <span className="eyebrow">{eyebrow}</span>
        <h2 className="font-display font-semibold text-3xl md:text-[40px] leading-[1.1] tracking-tight">{title}</h2>
      </div>
      {link && (
        <Link to={link.to} className="hidden sm:inline-flex shrink-0 items-center gap-2 text-cyan font-medium hover:text-ink transition-colors">
          {link.label} <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}

export const Home = () => {
  const [latest, setLatest] = useState<Article[] | null>(null);
  const [useful, setUseful] = useState<Article[] | null>(null);
  const [showCanvas, setShowCanvas] = useState(false);
  const chatEnabled = useChatStore((s) => s.enabled);
  const openChat = useChatStore((s) => s.setOpen);
  const location = useLocation();

  useEffect(() => {
    fetchArticles('blog').then((a) => setLatest(a.slice(0, 3))).catch(() => setLatest([]));
    fetchArticles('useful').then((a) => setUseful(a.slice(0, 4))).catch(() => setUseful([]));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) {
      const t = setTimeout(() => setShowCanvas(true), 150);
      return () => clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    if (location.hash) {
      const el = document.querySelector(location.hash);
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  }, [location.hash]);

  return (
    <div className="bg-night">
      {/* HERO */}
      <section className="relative min-h-[92svh] flex items-center overflow-hidden">
        <div className="absolute inset-0" aria-hidden>
          <div className="absolute inset-0 bg-[radial-gradient(60%_70%_at_75%_40%,color-mix(in_oklab,var(--color-cyan)_16%,transparent),color-mix(in_oklab,var(--color-violet)_8%,transparent)_45%,transparent_75%)]" />
          {showCanvas && (
            <Suspense fallback={null}>
              <CosmicCanvas />
            </Suspense>
          )}
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-night pointer-events-none" />
        </div>

        <div className="relative mx-auto max-w-7xl w-full px-5 md:px-10 pt-28 pb-20 pointer-events-none">
          {/* data-nosnippet: Google shows the page's description instead of this text */}
          <motion.div
            data-nosnippet=""
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="max-w-3xl flex flex-col gap-6 md:gap-7"
          >
            <span className="eyebrow">Моят онлайн гараж</span>
            <h1 className="font-display font-semibold text-[40px] sm:text-6xl lg:text-[64px] leading-[1.06] tracking-[-0.03em]">
              Загубихте се в нета? Е, разходете се из сайта ми
            </h1>
            <p className="text-muted text-lg md:text-[19px] leading-relaxed max-w-xl">
              Хейо, аз съм Иво. Пиша за актуални теми, сатира и хакове. Мога да си пиша и с вас! Потърси ме в{' '}
              <Link to="/#contacts" className="pointer-events-auto text-ink underline underline-offset-4 hover:text-cyan">една от тези мрежи</Link>
              {chatEnabled && (
                <> или ми пиши <button onClick={() => openChat(true)} className="pointer-events-auto text-ink underline underline-offset-4 hover:text-cyan cursor-pointer">директно в чата</button></>
              )}.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-1 pointer-events-auto">
              <Link to="/blog" className="inline-flex items-center justify-center gap-2.5 rounded-full bg-cyan text-night font-medium px-6 py-3.5 hover:brightness-110 transition">
                Към блога <ArrowRight size={16} />
              </Link>
              <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2.5 rounded-full border border-line font-medium px-6 py-3.5 hover:border-ink/25 transition-colors">
                Влез в Discord <ArrowRight size={16} />
              </a>
            </div>
          </motion.div>
        </div>

        <div className="hidden md:flex absolute bottom-6 left-10 items-center gap-2 font-mono text-xs text-muted pointer-events-none">
          <MousePointer2 size={12} /> Клика на мишката ИЗБУХВА, при втори клик ИЗБУХВАТ два клика
        </div>
      </section>

      {/* LATEST */}
      <section className="mx-auto max-w-7xl px-5 md:px-10 py-16 md:py-20">
        <SectionHead eyebrow="Тефтера ми" title="Последни статии" link={{ to: '/blog', label: 'Всички статии' }} />
        {latest === null ? (
          <div className="grid md:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => <div key={i} className="card h-80 animate-pulse" />)}
          </div>
        ) : latest.length === 0 ? (
          <p className="text-muted">Скоро тук ще има статии.</p>
        ) : (
          <div className="grid md:grid-cols-3 gap-5">
            {latest.map((a) => <ArticleCard key={a.id} article={a} />)}
          </div>
        )}
        <Link to="/blog" className="sm:hidden mt-6 inline-flex items-center gap-2 text-cyan font-medium">
          Всички статии <ArrowRight size={16} />
        </Link>
      </section>

      {/* GAMES */}
      <section className="mx-auto max-w-7xl px-5 md:px-10 pb-16 md:pb-20">
        <SectionHead eyebrow="IvoStation" title="Поцъкай си нещичко :))" link={{ to: '/games', label: 'Всички игри' }} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {games.map((game) => <GameCard key={game.id} game={game} />)}
        </div>
      </section>

      {/* USEFUL + CONTACTS */}
      <section className="mx-auto max-w-7xl px-5 md:px-10 pb-24 grid lg:grid-cols-2 gap-5">
        <div className="card rounded-3xl p-7 md:p-9 flex flex-col gap-5 min-w-0">
          <span className="eyebrow">Хакове</span>
          <h2 className="font-display font-medium text-2xl tracking-tight">Малки неща, с които можеш да си помогнеш ;)</h2>
          <ul className="flex flex-col">
            {(useful ?? []).map((a) => (
              <li key={a.id}>
                <Link to={`/article/${a.id}`} className="group flex items-center justify-between gap-4 py-4 border-t border-line">
                  <span className="flex flex-col gap-1">
                    <span className="font-semibold text-lg group-hover:text-cyan transition-colors">{a.title}</span>
                    <span className="text-muted">{a.tag || 'Други'}</span>
                  </span>
                  <ArrowUpRight size={18} className="text-muted shrink-0 group-hover:text-cyan transition-colors" />
                </Link>
              </li>
            ))}
            {useful !== null && useful.length === 0 && (
              <li className="py-4 border-t border-line text-muted">Още търся такива, бързата работа срам за майстора, нали знаеш.</li>
            )}
          </ul>
          <Link to="/useful" className="mt-auto inline-flex items-center gap-2 text-cyan font-medium">
            Виж всички <ArrowRight size={16} />
          </Link>
        </div>

        <div id="contacts" className="min-w-0 scroll-mt-24 rounded-3xl border border-line p-7 md:p-9 flex flex-col gap-4 bg-[linear-gradient(150deg,color-mix(in_oklab,var(--color-violet)_18%,var(--color-surface))_0%,var(--color-surface)_100%)]">
          <span className="eyebrow">Call me maybe</span>
          <h2 className="font-display font-medium text-2xl tracking-tight mb-1">Къде да ме намериш</h2>
          {contacts.map(({ name, desc, url, icon: Icon }) => (
            <a
              key={name}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-4 rounded-2xl bg-surface border border-line px-5 py-4 hover:border-ink/20 transition-colors"
            >
              <span className="size-11 shrink-0 rounded-xl bg-raised flex items-center justify-center">
                <Icon size={20} className="text-cyan" />
              </span>
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="font-semibold text-lg">{name}</span>
                <span className="text-muted truncate">{desc}</span>
              </span>
              <ArrowRight size={18} className="text-muted group-hover:text-ink group-hover:translate-x-0.5 transition" />
            </a>
          ))}
        </div>
      </section>

      <Footer />
    </div>
  );
};
