// Shared by the pages and the worker
export const MAX_CHAT_TEXT = 2000;
export const MAX_CHAT_NAME = 40;

export interface ChatMessage {
  id: number;
  from_admin: number;
  text: string;
  created_at: number;
}

/** What a visitor sees: their own conversation only. */
export interface VisitorChat {
  enabled: boolean;
  started: boolean;
  unread: number;
  messages: ChatMessage[];
}

export interface Conversation {
  id: string;
  name: string | null;
  last_at: number;
  last_text: string;
  last_from_admin: number;
  unread: number;
}

/** For the admin panel. The numbers cover the last 7 days. */
export interface ChatOverview {
  enabled: boolean;
  /** Whether new messages are also sent to Discord */
  notifies: boolean;
  /** Whether there is a bot, so they can be answered there */
  replies: boolean;
  opens: number;
  started: number;
  received: number;
  conversations: Conversation[];
}
