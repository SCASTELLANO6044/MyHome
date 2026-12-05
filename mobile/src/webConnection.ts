import { Connection } from './types';
const KEY = 'myhome.tv-connection.v1';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function readWebConnection(storage: Storage): string | null {
  try { return storage.getItem(KEY); } catch { return null; }
}
export function saveWebConnection(storage: Storage, connection: Connection | null) {
  // Only the explicit TV-hosted Home Screen mode persists a web connection.
  // Ordinary PC browser previews keep their connection in memory as before.
  try {
    if (connection?.mode === 'tv') storage.setItem(KEY, JSON.stringify(connection));
    else storage.removeItem(KEY);
  } catch { /* The private setup fragment also survives in the Home Screen URL. */ }
}
