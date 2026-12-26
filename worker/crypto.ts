export const hex = (bytes: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

export const digest = async (algorithm: 'SHA-1' | 'SHA-256', text: string) =>
  hex(await crypto.subtle.digest(algorithm, new TextEncoder().encode(text)));
