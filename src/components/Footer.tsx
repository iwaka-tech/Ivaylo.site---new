import React from 'react';

export const Footer = () => (
  <footer className="border-t border-line">
    <div className="mx-auto max-w-7xl px-5 md:px-10 py-8 flex flex-col sm:flex-row gap-2 justify-between text-faint text-sm">
      <span>© {new Date().getFullYear()} ivaylo.site</span>
      <span>Направено с любопитство и малко звезден прах</span>
    </div>
  </footer>
);
