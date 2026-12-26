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
