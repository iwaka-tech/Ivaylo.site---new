/** Calls the API and throws the server's message when it refuses. */
export async function chatRequest<T = unknown>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok) throw new Error(result?.error ?? 'Нещо се обърка. Опитай пак.');
  return result;
}

/** Calls `onChange` whenever the server says there is something new. Returns a function that stops it. */
export function watchChat(path: string, onChange: () => void): () => void {
  let stopped = false;
  let ws: WebSocket;
  let retry: ReturnType<typeof setTimeout>;
  const connect = (again: boolean) => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}${path}`);
    ws.onopen = () => { if (again) onChange(); }; // something may have come while it was down
    ws.onmessage = (e) => { if (e.data === 'changed') onChange(); };
    ws.onclose = () => { if (!stopped) retry = setTimeout(() => connect(true), 5000); };
  };
  connect(false);
  const ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 45_000);
  return () => { stopped = true; clearInterval(ping); clearTimeout(retry); ws.close(); };
}

export const chatTime = (time: number) => {
  const date = new Date(time);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString('bg-BG', { ...(today ? {} : { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' });
};
