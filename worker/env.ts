import type { Gate } from './gate';
import type { LiveRoom } from './live';

export interface Env {
  DB: D1Database;
  LIVE: DurableObjectNamespace<LiveRoom>;
  GATE: DurableObjectNamespace<Gate>;
  // Secrets, set with `wrangler secret put`
  ADMIN_USER?: string;
  ADMIN_PASSWORD?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
}
