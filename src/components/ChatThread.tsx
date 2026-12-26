import React, { useEffect, useRef, useState } from 'react';
import { SendHorizontal } from 'lucide-react';
import { MAX_CHAT_TEXT, type ChatMessage } from '../lib/chat';
import { chatTime } from '../lib/chat-client';

/** The messages and the box for a new one. `mine` tells whose messages go on the right. */
export const ChatThread = ({ messages, mine, empty, onSend, children }: {
  messages: ChatMessage[];
  mine: 'visitor' | 'admin';
  empty?: string;
  onSend: (text: string) => Promise<void>;
  children?: React.ReactNode;
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const last = messages.at(-1)?.id;

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [last]);
  useEffect(() => input.current?.focus(), []);

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      await onSend(text.trim());
      setText('');
    } catch (e) {
      setError(e instanceof TypeError ? 'Няма връзка. Опитай пак.' : (e as Error).message);
    } finally {
      setSending(false);
      input.current?.focus();
    }
  };

  return (
    <>
      <div ref={list} role="log" aria-label="Съобщения" tabIndex={0} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 flex flex-col gap-3">
        {messages.length === 0 && empty && <p className="text-muted leading-relaxed">{empty}</p>}
        {messages.map((m) => {
          const own = (m.from_admin === 1) === (mine === 'admin');
          return (
            <div key={m.id} className={`max-w-[85%] flex flex-col gap-1 ${own ? 'self-end items-end' : 'self-start items-start'}`}>
              <p className={`rounded-2xl px-4 py-2.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${own ? 'bg-cyan text-night' : 'bg-raised text-ink'}`}>
                <span className="sr-only">{own ? 'Ти: ' : mine === 'admin' ? 'Гост: ' : 'Иво: '}</span>{m.text}
              </p>
              <span className="text-xs text-muted">{chatTime(m.created_at)}</span>
            </div>
          );
        })}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t border-line p-3 flex flex-col gap-2">
        {children}
        {error && <p role="alert" className="text-sm text-ink px-1">{error}</p>}
        <div className="flex items-end gap-3">
          <textarea
            ref={input} value={text} rows={2} maxLength={MAX_CHAT_TEXT} aria-label="Съобщение" placeholder="Съобщение"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(); }
            }}
            className="flex-1 min-w-0 resize-none rounded-xl bg-night border border-line px-3.5 py-2.5 text-base text-ink placeholder:text-muted"
          />
          <button type="submit" disabled={!text.trim() || sending} aria-label="Изпрати" className="size-11 shrink-0 rounded-full bg-cyan text-night flex items-center justify-center disabled:opacity-40">
            <SendHorizontal size={18} />
          </button>
        </div>
      </form>
    </>
  );
};
