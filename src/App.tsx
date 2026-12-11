/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { useGameStore } from './store/useGameStore';
import { Navbar } from './components/Navbar';
import { Home } from './pages/Home';
import { Blog } from './pages/Blog';
import { Useful } from './pages/Useful';
import { Login } from './pages/Login';
import { ArticleDetail } from './pages/ArticleDetail';
import { NotFound } from './pages/NotFound';

const Admin = lazy(() => import('./pages/Admin').then(module => ({ default: module.Admin })));

export default function App() {
  const connect = useGameStore((state) => state.connect);
  const disconnect = useGameStore((state) => state.disconnect);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return (
    <Router>
      <div className="relative w-full min-h-screen bg-night text-ink font-sans">
        <Navbar />
        <Suspense fallback={<div className="min-h-screen bg-night flex items-center justify-center text-muted">Зареждане…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/useful" element={<Useful />} />
            <Route path="/login" element={<Login />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/article/:id" element={<ArticleDetail />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </div>
    </Router>
  );
}
