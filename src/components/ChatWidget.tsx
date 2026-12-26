import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle, X } from 'lucide-react';
import { MAX_CHAT_NAME } from '../lib/chat';
import { chatRequest, watchChat } from '../lib/chat-client';
import { useChatStore } from '../store/useChatStore';
import { ChatThread } from './ChatThread';

/** The chat button and window on every page except the admin's. Shows nothing while the chat is off. */
export const ChatWidget = () => {
  const { enabled, started, unread, messages, open, load, setOpen } = useChatStore();
  const [name, setName] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const hidden = pathname === '/admin' || pathname === '/login';

  useEffect(() => { if (!hidden) load(); }, [load, hidden]);
  // Only someone who has already written can get an answer
  useEffect(() => {
    if (enabled && started && !hidden) return watchChat('/api/chat/live', load);
  }, [enabled, started, hidden, load]);

  if (!enabled || hidden) return null;

  const close = () => {
    setOpen(false);
    setTimeout(() => button.current?.focus());
  };
  const send = async (text: string) => {
    await chatRequest('/api/chat', 'POST', { text, name });
    await load();
  };

  if (open) {
    return (
      <section
        role="dialog" aria-label="Чат с Иво" onKeyDown={(e) => e.key === 'Escape' && close()}
        className="fixed z-[60] inset-x-3 bottom-3 sm:left-auto sm:right-6 sm:bottom-6 sm:w-96 h-[min(34rem,calc(100dvh-6rem))] card shadow-2xl flex flex-col overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 pl-4 pr-2 py-2 border-b border-line">
          <h2 className="font-semibold text-lg">Чат с Иво</h2>
          <button onClick={close} aria-label="Затвори чата" className="size-11 flex items-center justify-center text-muted hover:text-ink"><X size={20} /></button>
        </header>
        <ChatThread messages={messages} mine="visitor" onSend={send}
          empty="Пиши ми. Ако ме няма, ще ти отговоря тук по-късно. Отвори сайта от същия браузър, за да видиш отговора.">
          {!started && (
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_CHAT_NAME} aria-label="Име (ако искаш)" placeholder="Име (ако искаш)"
              className="rounded-xl bg-night border border-line px-3.5 py-2.5 text-base text-ink placeholder:text-muted" />
          )}
        </ChatThread>
      </section>
    );
  }

  return (
    <button
      ref={button} onClick={() => setOpen(true)} aria-label={unread ? `Отвори чата, нови съобщения: ${unread}` : 'Отвори чата'}
      // On a phone it would cover the controls of a game
      className={`fixed z-40 right-4 bottom-4 sm:right-6 sm:bottom-6 size-14 rounded-full bg-cyan text-night shadow-xl items-center justify-center hover:brightness-110 transition ${
        pathname.startsWith('/games') ? 'hidden md:flex' : 'flex'}`}
    >
      <MessageCircle size={24} />
      {unread > 0 && <span className="absolute -top-1 -right-1 min-w-6 h-6 px-1.5 rounded-full bg-ink text-night text-sm font-semibold flex items-center justify-center">{unread}</span>}
    </button>
  );
};
