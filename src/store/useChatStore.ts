import { create } from 'zustand';
import type { VisitorChat } from '../lib/chat';
import { chatRequest } from '../lib/chat-client';

interface ChatState extends VisitorChat {
  open: boolean;
  load: () => Promise<void>;
  setOpen: (open: boolean) => void;
}

let counted = false;

export const useChatStore = create<ChatState>((set, get) => ({
  enabled: false,
  started: false,
  unread: 0,
  messages: [],
  open: false,

  load: async () => {
    try {
      const chat = await chatRequest<VisitorChat>('/api/chat');
      const open = get().open && chat.enabled;
      if (open && chat.unread) chatRequest('/api/chat/seen', 'POST').catch(() => {});
      set({ ...chat, open, unread: open ? 0 : chat.unread });
    } catch { /* the chat stays as it was */ }
  },

  setOpen: (open) => {
    set({ open });
    if (!open) return;
    if (get().unread) {
      chatRequest('/api/chat/seen', 'POST').catch(() => {});
      set({ unread: 0 });
    }
    if (!counted) {
      counted = true;
      chatRequest('/api/chat/opened', 'POST').catch(() => {});
    }
  },
}));
