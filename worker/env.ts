import type { ChatRoom } from './chat';
import type { Gate } from './gate';
import type { LiveRoom } from './live';

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  LIVE: DurableObjectNamespace<LiveRoom>;
  CHAT: DurableObjectNamespace<ChatRoom>;
  GATE: DurableObjectNamespace<Gate>;
  // Secrets, set with `wrangler secret put`
  ADMIN_USER?: string;
  ADMIN_PASSWORD?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  DISCORD_WEBHOOK_URL?: string;
  DISCORD_BOT_TOKEN?: string;
  MCP_KEY?: string;
}
