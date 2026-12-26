import { digest } from './crypto';
import type { Env } from './env';

const UPLOAD_FOLDER = 'ivaylo_blog';

/** What an upload to Cloudinary must carry, or null when the keys are missing. */
export async function signUpload(env: Env) {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = env;
  if (!cloudName || !apiKey || !secret) return null;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = await digest('SHA-1', `folder=${UPLOAD_FOLDER}&timestamp=${timestamp}${secret}`);
  return { cloudName, apiKey, timestamp, folder: UPLOAD_FOLDER, signature };
}

// Formats the site can show. HEIC and MOV are turned into JPG and MP4 by webUrl
const FORMATS = 'jpg,jpeg,png,gif,webp,avif,heic,heif,mp4,webm,mov,avi,mkv,mp3,wav,ogg,m4a,aac,flac';

/** Everything a browser or curl needs for sending files to Cloudinary for the next hour. */
export interface SignedUpload {
  url: string;
  fields: Record<string, string | number>;
}

export async function signMediaUpload(env: Env): Promise<SignedUpload | null> {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = env;
  if (!cloudName || !apiKey || !secret) return null;
  const timestamp = Math.floor(Date.now() / 1000);
  // Signed in alphabetical order, as Cloudinary wants
  const signature = await digest('SHA-1', `allowed_formats=${FORMATS}&folder=${UPLOAD_FOLDER}&timestamp=${timestamp}${secret}`);
  return {
    url: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
    fields: { allowed_formats: FORMATS, api_key: apiKey, folder: UPLOAD_FOLDER, signature, timestamp },
  };
}

const isOurs = (env: Env, url: string) =>
  !!env.CLOUDINARY_CLOUD_NAME && url.startsWith(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/`);

/** One of our files in a format that every browser shows; any other address as it is. */
export const webUrl = (env: Env, url: string) =>
  isOurs(env, url) ? url.replace(/\.(heic|heif)$/i, '.jpg').replace(/\.(mov|avi|mkv)$/i, '.mp4') : url;

/** A file that is already in our Cloudinary, or null for any other address. */
export const ownMedia = (env: Env, url: string) => {
  const kind = isOurs(env, url) && url.match(/^https:\/\/[^/]+\/[^/]+\/(image|video)\/upload\//)?.[1];
  if (!kind) return null;
  const media_type = kind === 'image' ? 'image' : /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(url) ? 'audio' : 'video';
  return { media_url: webUrl(env, url), media_type };
};

/** Copies a file from a public address to Cloudinary. Returns an error message or the new file. */
export async function uploadFromUrl(env: Env, url: string): Promise<{ media_url: string; media_type: string } | string> {
  if (URL.parse(url)?.protocol !== 'https:') return 'Адресът на файла трябва да започва с https://.';
  const signed = await signUpload(env);
  if (!signed) return 'Качването на файлове не е настроено: липсват ключовете за Cloudinary.';
  const form = new FormData();
  form.append('file', url);
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('folder', signed.folder);
  form.append('signature', signed.signature);
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/auto/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(60_000) });
    const file = await res.json<any>().catch(() => null);
    if (!res.ok || !file?.secure_url) return `Файлът не се качи: ${file?.error?.message ?? res.status}`;
    // Cloudinary keeps audio under "video", and documents under "image" or "raw"
    if (file.resource_type === 'raw' || file.format === 'pdf') return 'Файлът не е снимка, видео или аудио.';
    return { media_url: file.secure_url, media_type: file.resource_type === 'image' ? 'image' : file.is_audio ? 'audio' : 'video' };
  } catch {
    return 'Няма връзка с Cloudinary или качването отне твърде много време.';
  }
}
