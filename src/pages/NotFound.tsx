import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { DISCORD_URL } from '../components/Navbar';

export const NotFound = () => (
  <main className="min-h-screen bg-night flex items-center px-5 md:px-10">
    <div className="mx-auto max-w-2xl flex flex-col gap-6">
      <span className="eyebrow">Грешка 404</span>
      <h1 className="font-display font-semibold text-3xl md:text-5xl leading-[1.12] tracking-tight">
        За съжаление тук няма обхват към сайта ми, поскарай ми се в{' '}
        <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="text-cyan underline decoration-2 underline-offset-4">дискорд</a>
      </h1>
      <p className="text-muted text-lg">Адресът може да е грешен или статията да е премахната.</p>
      <Link to="/" className="self-start inline-flex items-center gap-2.5 rounded-full bg-cyan text-night font-medium px-6 py-3.5">
        Към началото <ArrowRight size={16} />
      </Link>
    </div>
  </main>
);
