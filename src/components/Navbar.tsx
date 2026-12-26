import { SITE_NAME } from '../../site.config';
import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, ArrowRight } from 'lucide-react';
import { ThemePicker } from './ThemePicker';

export const DISCORD_URL = 'https://discord.gg/YGAWzngc';

const navItems = [
  { to: '/', label: 'Начало', end: true },
  { to: '/blog', label: 'Тефтера ми' },
  { to: '/useful', label: 'Хакове' },
  { to: '/games', label: 'IvoStation' },
  { to: '/#contacts', label: 'Call me maybe' },
];

export const Navbar = () => {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname, location.hash]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `text-[15px] font-medium transition-colors ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`;

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-colors duration-300 ${
        scrolled || open ? 'bg-night/80 backdrop-blur-xl border-b border-line' : 'border-b border-transparent'
      }`}
    >
      <nav className="mx-auto max-w-7xl px-5 md:px-10 h-16 md:h-20 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5" aria-label={`${SITE_NAME} — начало`}>
          <span className="size-2.5 rounded-full bg-cyan shadow-[0_0_12px] shadow-cyan/70" />
          <span className="font-display font-medium text-lg md:text-[22px] tracking-tight">{SITE_NAME}</span>
        </Link>

        <div className="hidden lg:flex ml-auto items-center gap-9">
          {navItems.map((item) =>
            item.to.includes('#') ? (
              <a key={item.to} href={item.to} className="text-[15px] font-medium text-muted hover:text-ink transition-colors">
                {item.label}
              </a>
            ) : (
              <NavLink key={item.to} to={item.to} end={item.end} className={linkCls}>
                {item.label}
              </NavLink>
            ),
          )}
          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-2.5 text-[15px] font-medium hover:border-ink/25 transition-colors"
          >
            Discord <ArrowRight size={16} />
          </a>
        </div>

        <div className="flex items-center gap-1 lg:ml-3">
          <ThemePicker />
          <button
            className="lg:hidden p-2 -mr-2 text-ink"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Затвори менюто' : 'Отвори менюто'}
            aria-expanded={open}
          >
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="lg:hidden px-5 md:px-10 pb-6 flex flex-col gap-1">
          {navItems.map((item) => (
            <Link key={item.to} to={item.to} className="py-3 text-lg font-medium text-ink border-b border-line">
              {item.label}
            </Link>
          ))}
          <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="mt-4 text-center rounded-full bg-cyan text-night font-medium py-3">
            Влез в Discord
          </a>
        </div>
      )}
    </header>
  );
};
