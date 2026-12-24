import type { Usage } from '../src/lib/usage';
import type { Env } from './env';

/** The size limit of one D1 database on the free plan. */
const DB_LIMIT = 500 * 1024 * 1024;

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export const parseMedia = (data: any): Usage['media'] => {
  const total = data?.credits ?? data?.storage;
  if (!total) return null;
  return {
    unit: data.credits ? 'credits' : 'bytes',
    used: num(total.usage),
    limit: num(total.limit) || null,
    storage: num(data.storage?.usage),
    bandwidth: num(data.bandwidth?.usage),
  };
};

const mediaUsage = async (env: Env): Promise<Usage['media']> => {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = env;
  if (!cloud || !key || !secret) return null;
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/usage`, {
      headers: { Authorization: `Basic ${btoa(`${key}:${secret}`)}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error('Cloudinary usage:', res.status);
      return null;
    }
    return parseMedia(await res.json());
  } catch (err) {
    console.error('Cloudinary usage:', err);
    return null;
  }
};

export const getUsage = async (env: Env): Promise<Usage> => {
  const [db, media] = await Promise.all([env.DB.prepare('SELECT 1').run(), mediaUsage(env)]);
  return { database: { used: num(db.meta.size_after), limit: DB_LIMIT }, media };
};
