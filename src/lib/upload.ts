export type Media = { url: string; type: 'image' | 'audio' | 'video' };

const fail = (message: string): never => {
  const error = new Error(message);
  error.name = 'UploadError'; // the message is safe to show
  throw error;
};

/** Uploads a file from the browser straight to Cloudinary, signed by the server (admin only). */
export async function uploadMedia(file: File): Promise<Media> {
  const type = file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : 'image';

  const signed = await fetch('/api/upload-signature', { method: 'POST' });
  const data = await signed.json();
  if (!signed.ok) fail(signed.status === 401 ? 'Сесията изтече. Влез отново.' : data.error);

  const form = new FormData();
  form.append('file', file);
  form.append('api_key', data.apiKey);
  form.append('timestamp', String(data.timestamp));
  form.append('folder', data.folder);
  form.append('signature', data.signature);

  // Cloudinary keeps audio under "video"
  const kind = type === 'image' ? 'image' : 'video';
  const res = await fetch(`https://api.cloudinary.com/v1_1/${data.cloudName}/${kind}/upload`, { method: 'POST', body: form });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result?.secure_url) fail(`Файлът не се качи: ${result?.error?.message ?? res.status}`);
  return { url: result.secure_url, type };
}
