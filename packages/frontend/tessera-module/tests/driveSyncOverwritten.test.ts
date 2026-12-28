import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersistedSyncState, TesseraSnapshot } from '@tessera/core';
import { syncWithGoogleDrive } from '../src/services/driveSync.ts';
import { fixtures, okJson, withFetch } from './driveSyncFixtures.ts';

/** One Todos file on Drive. Like Drive it takes every upload, also one that is out of date. */
function drive(content: TesseraSnapshot) {
  const file = { content, rev: 1 };
  const restore = withFetch((url, init) => {
    const meta = { id: 'drive-file', headRevisionId: `rev-${file.rev}` };
    if (url.includes('upload/drive')) {
      const body = String(init?.body);
      file.content = JSON.parse(
        body.slice(body.indexOf('{"schemaVersion"'), body.lastIndexOf('}') + 1)
      );
      file.rev++;
      return okJson({ ...meta, headRevisionId: `rev-${file.rev}` });
    }
    if (url.includes('alt=media')) return okJson(file.content);
    return url.includes('/files?') ? okJson({ files: [meta] }) : okJson(meta);
  });
  return { file, restore };
}

const first = (snapshot: TesseraSnapshot) => snapshot.items[0]!;
const edited = (
  from: TesseraSnapshot,
  change: Partial<TesseraSnapshot['items'][0]>,
  updatedAt: number
): TesseraSnapshot => ({
  ...from,
  updatedAt,
  items: [{ ...first(from), ...change, updatedAt }, ...from.items.slice(1)],
});

const both = { title: 'from here', priority: 'high' };
const hundred = Array.from({ length: 100 }, (_, i) => `up-${i}`);
for (const [name, theirs, after, expected, earlier] of [
  ['another field', { priority: 'high' }, -1000, both, []],
  ['another field, later', { priority: 'high' }, 1000, both, []],
  [
    'another field, later, 100 uploads',
    { priority: 'high' },
    1000,
    both,
    hundred,
  ],
  [
    'the same field',
    { title: 'from there' },
    -1000,
    { title: 'from here' },
    [],
  ],
  ['the same field, later', { title: 'there' }, 1000, { title: 'there' }, []],
] as const)
  test(`an upload that another device overwrites in the same second is kept: ${name}`, async () => {
    const { base, syncState } = fixtures();
    const now = Date.now();
    const { file, restore } = drive({
      ...base,
      uploads: earlier,
    } as TesseraSnapshot);
    try {
      let state: PersistedSyncState = syncState;
      const sync = async (local: TesseraSnapshot) => {
        const result = await syncWithGoogleDrive({
          local,
          syncState: state,
          accessToken: 'token',
        });
        state = {
          ...state,
          lastSyncedSeq: state.localSeq,
          lastSyncedRevId: result.remoteRevId,
          baseSnapshot: result.merged,
        };
        return result.merged;
      };
      const mine = await sync(edited(base, { title: 'from here' }, now));
      assert.equal(first(file.content).title, 'from here');

      // The other device had read the file before that upload.
      file.content = {
        ...edited(base, theirs, now + after),
        uploads: [...earlier.slice(1), 'theirs'],
      } as TesseraSnapshot;
      file.rev++;
      const merged = await sync(mine);
      for (const [key, value] of Object.entries(expected)) {
        assert.equal(first(merged)[key as 'title'], value);
        assert.equal(first(file.content)[key as 'title'], value);
      }
    } finally {
      restore();
    }
  });

test('a change that another device takes back on purpose stays taken back', async () => {
  const { base, syncState } = fixtures();
  const { file, restore } = drive(base);
  try {
    const sync = (local: TesseraSnapshot, state: PersistedSyncState) =>
      syncWithGoogleDrive({ local, syncState: state, accessToken: 'token' });
    const now = Date.now();
    const { merged, remoteRevId } = await sync(
      edited(base, { title: 'from here' }, now),
      syncState
    );
    // It started from that upload, so the file names both.
    const { title } = first(base);
    const { uploads } = file.content as { uploads?: string[] };
    file.content = {
      ...edited(file.content, { title }, now + 1000),
      uploads: [...uploads!, 'theirs'],
    } as TesseraSnapshot;
    file.rev++;
    const again = await sync(merged, {
      ...syncState,
      lastSyncedSeq: syncState.localSeq,
      lastSyncedRevId: remoteRevId,
      baseSnapshot: merged,
    });
    assert.equal(first(again.merged).title, title);
  } finally {
    restore();
  }
});
