import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export const NotFound = () => (
  <main className="min-h-screen bg-night flex items-center px-5 md:px-10">
    <div className="mx-auto max-w-2xl flex flex-col gap-6">
      <span className="eyebrow">Грешка 404</span>
      <h1 className="font-display font-semibold text-4xl md:text-6xl leading-[1.08] tracking-tight">Тази страница се изгуби в космоса</h1>
      <p className="text-muted text-lg">Адресът може да е грешен или статията да е премахната.</p>
      <Link to="/" className="self-start inline-flex items-center gap-2.5 rounded-full bg-cyan text-night font-medium px-6 py-3.5">
        Към началото <ArrowRight size={16} />
      </Link>
    </div>
  </main>
);
