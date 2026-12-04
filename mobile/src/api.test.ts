import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseConnection, request } from './api';

const token = 'a'.repeat(43);
const connection = { url: 'http://10.0.1.27:8787', token };
const code = Buffer.from(JSON.stringify(connection)).toString('base64url');

test('connection accepts the computer code, its QR link, and stored JSON', () => {
  assert.deepEqual(parseConnection(code), connection);
  assert.deepEqual(parseConnection(`${connection.url}/#setup=${code}`), connection);
  assert.deepEqual(parseConnection(JSON.stringify(connection)), connection);
});

test('connection refuses public addresses, embedded credentials and incomplete keys', () => {
  for (const url of ['http://example.com', 'http://8.8.8.8', 'http://10.0.1.27/secret', 'http://person:pass@10.0.1.27', 'javascript:alert(1)']) {
    assert.throws(() => parseConnection(JSON.stringify({ url, token })));
  }
  assert.throws(() => parseConnection('incomplete code'));
  assert.throws(() => parseConnection(JSON.stringify({ ...connection, token: 'short' })));
});

test('API preserves structured error and never automatically retries controls', async () => {
  let calls = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    calls++;
    assert.equal(input, `${connection.url}/api/devices/stick/key`);
    assert.equal((options?.headers as Record<string, string>).Authorization, `Bearer ${token}`);
    return new Response(JSON.stringify({ error: 'Stick is offline' }), { status: 503 });
  };
  try {
    await assert.rejects(request(connection, '/devices/stick/key', 'POST', { key: 'power' }), /Stick is offline/);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; }
});
