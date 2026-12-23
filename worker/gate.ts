import { DurableObject } from 'cloudflare:workers';
import bcrypt from 'bcryptjs';
import type { Env } from './env';

/**
 * Rate limits and password hashing.
 * They live in a Durable Object because a plain Worker on the free plan gets 10 ms of CPU
 * per request (bcrypt needs more) and has no memory shared between requests.
 */
export class Gate extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS buckets (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset INTEGER NOT NULL)');
  }

  /** Counts one hit. Returns 0 if allowed, otherwise the seconds until the limit resets. */
  hit(key: string, max: number, windowMs: number): number {
    const now = Date.now();
    this.sql.exec('DELETE FROM buckets WHERE reset < ?', now);
    const row = this.sql
      .exec<{ count: number; reset: number }>(
        `INSERT INTO buckets (key, count, reset) VALUES (?, 1, ?)
         ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count, reset`,
        key, now + windowMs)
      .one();
    return row.count > max ? Math.max(1, Math.ceil((row.reset - now) / 1000)) : 0;
  }

  verify(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  hash(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }
}
