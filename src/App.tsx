/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useEffect, Suspense, lazy } from 'react';
import { NOT_FOUND, pageMeta } from './lib/meta';
import { syncBrowserColor } from './lib/theme';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { useGameStore } from './store/useGameStore';
import { ChatWidget } from './components/ChatWidget';
import { Navbar } from './components/Navbar';
import { Home } from './pages/Home';
import { Blog } from './pages/Blog';
import { Useful } from './pages/Useful';
import { Games } from './pages/Games';
import { Login } from './pages/Login';
import { ArticleDetail } from './pages/ArticleDetail';
import { NotFound } from './pages/NotFound';

const Admin = lazy(() => import('./pages/Admin').then(module => ({ default: module.Admin })));

/** Keeps the browser tab's title right when moving between pages. An article sets its own. */
const PageTitle = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const meta = pageMeta(pathname);
    if (meta || !pathname.startsWith('/article/')) document.title = (meta ?? NOT_FOUND).title;
  }, [pathname]);
  return null;
};

export default function App() {
  const connect = useGameStore((state) => state.connect);
  const disconnect = useGameStore((state) => state.disconnect);

  useEffect(syncBrowserColor, []);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return (
    <Router>
      <PageTitle />
      <div className="relative w-full min-h-screen bg-night text-ink font-sans">
        <Navbar />
        <Suspense fallback={<div className="min-h-screen bg-night flex items-center justify-center text-muted">Зареждане…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/useful" element={<Useful />} />
            <Route path="/games" element={<Games />} />
            <Route path="/games/:id" element={<Games />} />
            <Route path="/login" element={<Login />} />
            <Route path="/admin" element={<div data-theme="cosmos" className="text-ink font-sans"><Admin /></div>} />
            <Route path="/article/:id" element={<ArticleDetail />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        <ChatWidget />
      </div>
    </Router>
  );
}
