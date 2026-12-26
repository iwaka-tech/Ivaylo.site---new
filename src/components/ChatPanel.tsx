import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import type { ChatMessage, ChatOverview } from '../lib/chat';
import { chatRequest, chatTime, watchChat } from '../lib/chat-client';
import { ChatThread } from './ChatThread';

/** The direct chat in the admin panel: the switch, how much it is used, and the conversations. */
export const ChatPanel = () => {
  const [chat, setChat] = useState<ChatOverview | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState('');
  const [test, setTest] = useState<{ busy?: boolean; ok?: boolean; text: string; invite?: string } | null>(null);
  const current = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const id = current.current;
      if (id) {
        const thread = await chatRequest<ChatMessage[]>(`/api/admin/chat/${id}`);
        if (current.current === id) setMessages(thread);
      }
      setChat(await chatRequest<ChatOverview>('/api/admin/chat'));
      setError('');
    } catch {
      setError('Чатът не се зареди. Обнови страницата.');
    }
  }, []);

  useEffect(() => {
    load();
    return watchChat('/api/admin/chat/live', load);
  }, [load]);

  const select = (id: string | null) => {
    current.current = id;
    setSelected(id);
    setMessages([]);
    if (id) load();
  };

  const change = async (request: Promise<unknown>) => {
    try { await request; await load(); } catch (e) { setError((e as Error).message); }
  };

  const testDiscord = async () => {
    setTest({ busy: true, text: 'Пращам…' });
    try {
      const { error, replies, invite } = await chatRequest<{ error?: string; replies?: boolean; invite?: string }>('/api/admin/discord-test', 'POST');
      setTest(error ? { text: error, invite } : {
        ok: true,
        text: replies ? 'Готово. Вече можеш да отговаряш от Discord.' : 'Discord прие пробното съобщение. Виж канала на webhook-а.',
      });
    } catch (e) {
      setTest({ text: e instanceof TypeError ? 'Няма връзка със сайта. Опитай пак.' : (e as Error).message });
    }
  };

  const remove = (id: string) => {
    if (!window.confirm('Да изтрия ли целия разговор?')) return;
    select(null);
    change(chatRequest(`/api/admin/chat/${id}`, 'DELETE'));
  };

  const open = chat?.conversations.find((c) => c.id === selected);

  return (
    <section aria-label="Чат" className="bg-white/5 border border-white/10 rounded-2xl p-5 mb-10">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-white">Чат</h2>
        {chat && (
          <button role="switch" aria-checked={chat.enabled} onClick={() => change(chatRequest('/api/admin/chat', 'PUT', { enabled: !chat.enabled }))}
            className="flex items-center gap-3 py-2 text-sm text-gray-300">
            {chat.enabled ? 'Включен' : 'Изключен'}
            <span className={`w-11 h-6 rounded-full p-0.5 transition-colors ${chat.enabled ? 'bg-cyan-400' : 'bg-white/20'}`}>
              <span className={`block size-5 rounded-full bg-white transition-transform ${chat.enabled ? 'translate-x-5' : ''}`} />
            </span>
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-400 mt-3">{error}</p>}
      {chat && (
        <>
          <p className="text-sm text-gray-400 mt-1">
            Последните 7 дни: отваряния {chat.opens}, нови разговори {chat.started}, получени съобщения {chat.received}.
            {chat.notifies ? (chat.replies ? ' Новите съобщения се пращат и в Discord.' : ' Новите съобщения се пращат и в Discord, но оттам не може да се отговаря: липсва DISCORD_BOT_TOKEN.') : ' Известията в Discord не са настроени: липсва DISCORD_WEBHOOK_URL.'}
            {!chat.enabled && ' Докато е изключен, посетителите не го виждат.'}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
            <button onClick={testDiscord} disabled={test?.busy} className="rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-sm text-gray-300 disabled:opacity-50">Пробвай Discord</button>
            <p role="status" className={`text-sm ${test?.ok ? 'text-green-400' : test?.busy ? 'text-gray-400' : 'text-red-400'}`}>{test?.text}</p>
            {test?.invite && <a href={test.invite} target="_blank" rel="noopener noreferrer" className="text-sm text-cyan-400 underline underline-offset-4 py-2">Покани бота</a>}
          </div>
          {chat.conversations.length > 0 && (
            <div className="grid md:grid-cols-[18rem_1fr] gap-4 mt-5">
              <ul className={`flex-col gap-1 max-h-[28rem] overflow-y-auto ${open ? 'hidden md:flex' : 'flex'}`}>
                {chat.conversations.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => select(c.id)} aria-current={c.id === selected}
                      className={`w-full text-left rounded-xl px-4 py-3 ${c.id === selected ? 'bg-white/10' : 'hover:bg-white/5'}`}>
                      <span className="flex items-center justify-between gap-3">
                        <span className="font-medium text-white truncate">{c.name || 'Гост'}</span>
                        {c.unread > 0
                          ? <span aria-label={`Непрочетени: ${c.unread}`} className="min-w-5 h-5 px-1.5 rounded-full bg-cyan-400 text-black text-xs font-bold flex items-center justify-center">{c.unread}</span>
                          : <span className="text-xs text-gray-400 shrink-0">{chatTime(c.last_at)}</span>}
                      </span>
                      <span className="block text-sm text-gray-400 truncate">{c.last_from_admin ? 'Ти: ' : ''}{c.last_text}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {open ? (
                <div className="h-[28rem] flex flex-col min-w-0 rounded-xl border border-white/10 overflow-hidden">
                  <div className="flex items-center gap-2 px-2 py-1 border-b border-white/10">
                    <button onClick={() => select(null)} aria-label="Към разговорите" className="md:hidden size-11 flex items-center justify-center text-gray-300"><ArrowLeft size={18} /></button>
                    <h3 className="flex-1 min-w-0 truncate font-medium text-white md:pl-2">{open.name || 'Гост'}</h3>
                    <button onClick={() => remove(open.id)} aria-label="Изтрий разговора" className="size-11 flex items-center justify-center text-gray-400 hover:text-red-400"><Trash2 size={18} /></button>
                  </div>
                  <ChatThread key={open.id} messages={messages} mine="admin"
                    onSend={async (text) => { await chatRequest(`/api/admin/chat/${open.id}`, 'POST', { text }); await load(); }} />
                </div>
              ) : <p className="hidden md:flex items-center justify-center text-sm text-gray-400">Избери разговор.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
};
