import { Connection } from './types';

export function parseConnection(code: string): Connection {
  let value: unknown;
  try {
    let trimmed = code.trim();
    if (/^http:\/\//.test(trimmed)) trimmed = new URLSearchParams(new URL(trimmed).hash.slice(1)).get('setup') || '';
    value = JSON.parse(trimmed.startsWith('{') ? trimmed : atob(trimmed.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(trimmed.length / 4) * 4, '=')));
  } catch { throw new Error('Paste the complete connection code from your TV controller or computer.'); }
  if (!value || typeof value !== 'object' || !('url' in value) || !('token' in value) || typeof value.url !== 'string' || typeof value.token !== 'string') {
    throw new Error('That connection code is missing the home address or key.');
  }
  const url = new URL(value.url);
  const parts = url.hostname.split('.').map(Number);
  const privateIP = parts.length === 4 && parts.every(p => Number.isInteger(p) && p >= 0 && p <= 255) &&
    (parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || url.hostname === '127.0.0.1');
  if (url.protocol !== 'http:' || (!privateIP && url.hostname !== 'localhost') || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Use the private home-network address shown by MyHome.');
  }
  if (!/^[A-Za-z0-9_-]{32,100}$/.test(value.token)) throw new Error('That home key is incomplete. Copy the code again.');
  return { url: url.origin, token: value.token, ...('mode' in value && value.mode === 'tv' ? { mode: 'tv' as const } : {}) };
}

export async function request<T>(connection: Connection, path: string, method = 'GET', body?: unknown, timeout = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`${connection.url}/api${path}`, {
      method, signal: controller.signal,
      headers: { Authorization: `Bearer ${connection.token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The home service could not complete that action.');
    return data as T;
  } catch (error) {
    if (error instanceof Error && (error.name === 'AbortError' || error.message === 'Network request failed' || error.message === 'Failed to fetch')) {
      throw new Error(connection.mode === 'tv' ? 'Your TV controller is unreachable. Keep the stick powered, use the same Wi-Fi, and open MyHome Controller on the TV if needed.' : 'Your home is unreachable. Keep the computer on, use the same Wi-Fi, and allow local-network access.');
    }
    throw error;
  } finally { clearTimeout(timer); }
}
