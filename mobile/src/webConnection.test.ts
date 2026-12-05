import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readWebConnection, saveWebConnection } from './webConnection';
import { parseConnection } from './api';

const tv = { url: 'http://10.0.1.10:8787', token: 't'.repeat(43), mode: 'tv' as const };
function storage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
}
test('TV Home Screen connection survives a new app session and preserves its mode', () => {
  const disk = storage();
  saveWebConnection(disk, tv);
  assert.deepEqual(parseConnection(readWebConnection(disk)!), tv);
});
test('disconnect and switching to a PC preview clear the saved TV key', () => {
  const disk = storage();
  saveWebConnection(disk, tv);
  saveWebConnection(disk, null);
  assert.equal(readWebConnection(disk), null);
  saveWebConnection(disk, tv);
  saveWebConnection(disk, { url: 'http://10.0.1.27:8787', token: 'p'.repeat(43) });
  assert.equal(readWebConnection(disk), null);
});
test('blocked browser storage does not prevent setup-fragment connections', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
  assert.equal(readWebConnection(blocked), null);
  assert.doesNotThrow(() => saveWebConnection(blocked, tv));
  assert.deepEqual(parseConnection(JSON.stringify(tv)), tv);
});
