import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discardRecording } from './recordingCleanup';

test('cleanup never reads a native property after Expo releases the recorder', async () => {
  let released = false;
  let stopped = false;
  let reads = 0;
  const recorder = {
    get uri() {
      reads++;
      if (released) throw new Error('Unable to find the native shared object');
      return 'file:///voice.wav';
    },
    async stop() { stopped = true; await Promise.resolve(); released = true; },
  };
  const cachedUri = recorder.uri;
  const events: string[] = [];
  const cleanup = discardRecording(recorder, cachedUri,
    async () => { events.push('reset'); },
    async uri => { events.push(`delete:${uri}`); });
  assert.equal(stopped, true, 'stop must be called before yielding to Expo disposal');
  await cleanup;
  assert.equal(reads, 1, 'cleanup must use the previously captured path');
  assert.deepEqual(events, ['reset', 'delete:file:///voice.wav']);
});

test('unmount cleanup does not call an already released recorder', async () => {
  const events: string[] = [];
  await discardRecording(null, 'file:///voice.wav',
    async () => { events.push('reset'); }, async () => { events.push('delete'); });
  assert.deepEqual(events, ['reset', 'delete']);
});

test('stop, reset and deletion failures never reject or poison later cleanup', async () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    let deletions = 0;
    await assert.doesNotReject(discardRecording(
      { stop() { throw new Error('Native object released'); } },
      'file:///voice.wav',
      () => { throw new Error('Audio mode unavailable'); },
      async () => { deletions++; throw new Error('Already deleted'); },
    ));
    assert.equal(deletions, 1);
  }
});
