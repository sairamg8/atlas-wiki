import 'fake-indexeddb/auto';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { TesseraSnapshot } from '@tessera/core';
import { syncWithGoogleDrive } from '../src/services/driveSync.ts';
import { idbSaveBlob } from '../src/services/idbStore.ts';
import { fixtures, okJson, withFetch } from './driveSyncFixtures.ts';

/**
 * A slow or failing attachment holds up neither the todos nor the other
 * attachments. The code remembers open transfers while the app runs, so the
 * first test must stay first: only there has the app just started.
 */

const MINUTE = 60_000;
type Item = TesseraSnapshot['items'][number];

const attachment = (name: string) => ({
  id: name,
  name: `${name}.mp4`,
  size: 4,
  type: 'video/mp4',
  source: 'file' as const,
  dataUrl: null,
  blobHash: name,
});

/**
 * A todo file on Drive and a device in sync with it. The attachments are on
 * the device but not on Drive.
 */
async function setup(t: TestContext, names: string[]) {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  for (const name of names) await idbSaveBlob(name, `data:${name}`);
  const { base, syncState } = fixtures();
  base.items[0]!.attachments = names.map(attachment);
  const drive = {
    todos: base,
    rev: 1,
    attachments: new Set<string>(),
    /** Drive answers 500 for these attachments. */
    failing: new Set<string>(),
    /** An attachment that takes until its promise resolves. */
    slow: new Map<string, Promise<void>>(),
    /** For example "GET drive-file" or "POST video". */
    requests: [] as string[],
  };
  t.after(
    withFetch((url, init) => {
      const { pathname, searchParams } = new URL(url);
      const method = init?.method ?? 'GET';
      const body = String(init?.body ?? '');
      const hash = /atlas-action-blob-(\w+)\.json/.exec(body)?.[1];
      const id = hash ?? pathname.split('/').pop()!;
      drive.requests.push(`${method} ${id}`);
      if (drive.failing.has(id)) return new Response('', { status: 500 });
      if (method === 'POST') {
        const store = () => {
          drive.attachments.add(id);
          return okJson({ id });
        };
        return drive.slow.get(id)?.then(store) ?? store();
      }
      if (method === 'PATCH') {
        const json = body.slice(
          body.indexOf('{"schemaVersion"'),
          body.lastIndexOf('\r\n--')
        );
        drive.todos = JSON.parse(json);
        drive.rev++;
      }
      if (searchParams.has('alt')) return okJson(drive.todos);
      const todoFile = {
        id: 'drive-file',
        name: 'atlas_action_v1.json',
        headRevisionId: `rev-${drive.rev}`,
        parents: ['folder'],
      };
      const query = searchParams.get('q');
      if (!query) return okJson(todoFile);
      if (query.includes('apps.folder'))
        return okJson({ files: [{ id: 'folder' }] });
      if (!query.includes('atlas-action-blob-'))
        return okJson({ files: [todoFile] });
      const files = [...drive.attachments].map(name => ({
        id: name,
        name: `atlas-action-blob-${name}.json`,
      }));
      return okJson({ files });
    })
  );

  let local = base;
  let state = { ...syncState, localSeq: 1, baseSnapshot: base };
  let transfer: Promise<void> | null | undefined;
  return {
    drive,
    edit(change: (item: Item) => void) {
      t.mock.timers.tick(1);
      local = structuredClone(local);
      change(local.items[0]!);
      local.items[0]!.updatedAt = Date.now();
      state = { ...state, localSeq: state.localSeq + 1 };
    },
    /** The regular check, or "Sync now". Returns the attachment error. */
    async sync(manual = false) {
      const result = await syncWithGoogleDrive({
        local,
        syncState: state,
        accessToken: 'token',
        metadataOnlyCheck: !manual,
        retryAttachments: manual,
      });
      assert.equal(result.status, 'synced');
      local = result.merged;
      state = {
        ...state,
        lastSyncedSeq: state.localSeq,
        lastSyncedRevId: result.remoteRevId,
        baseSnapshot: result.remoteSnapshot ?? state.baseSnapshot,
      };
      transfer = result.transfer;
      return result.attachmentError;
    },
    /** The transfer that went on after the last sync. */
    transfer: () => transfer,
  };
}

const rename = (item: Item) => {
  item.title = 'Edited here';
};

test('after a start a missing attachment is uploaded although no todo changed', async t => {
  const { drive, sync } = await setup(t, ['video']);
  assert.equal(await sync(), null);
  assert.deepEqual([...drive.attachments], ['video']);
  // Other devices look for attachments only when the todo file changes.
  assert.equal(drive.rev, 2);

  drive.requests.length = 0;
  assert.equal(await sync(), null);
  assert.deepEqual(drive.requests, ['GET drive-file']);
});

test('a failing attachment stops neither the todos nor the other attachments', async t => {
  const { drive, edit, sync } = await setup(t, ['bad', 'b', 'c', 'd', 'e']);
  const error = 'bad.mp4: Drive attachment upload failed (500)';
  drive.failing.add('bad');
  edit(rename);
  assert.equal(await sync(), error);
  assert.equal(drive.todos.items[0]!.title, 'Edited here');

  assert.equal(await sync(), error);
  assert.deepEqual([...drive.attachments].sort(), ['b', 'c', 'd', 'e']);
});

test('tries a failed attachment again after 1 minute, then after 2', async t => {
  const { drive, edit, sync } = await setup(t, ['late']);
  const tries = () => drive.requests.filter(r => r === 'POST late').length;
  drive.failing.add('late');
  edit(rename);
  for (const [wait, expected] of [
    [0, 1],
    [MINUTE - 1, 1],
    [1, 2],
    [2 * MINUTE - 1, 2],
  ]) {
    t.mock.timers.tick(wait!);
    assert.equal(
      await sync(),
      'late.mp4: Drive attachment upload failed (500)'
    );
    assert.equal(tries(), expected);
  }

  drive.failing.clear();
  const { rev } = drive;
  t.mock.timers.tick(1);
  assert.equal(await sync(), null);
  assert.equal(tries(), 3);
  assert.equal(drive.rev, rev + 1);
});

test('a large attachment goes on after the sync, and no todo waits for it', async t => {
  const { drive, edit, sync, transfer } = await setup(t, ['film']);
  const line = Promise.withResolvers<void>();
  drive.slow.set('film', line.promise);
  edit(rename);
  await sync();
  assert.equal(drive.todos.items[0]!.title, 'Edited here');
  const running = transfer();
  assert.ok(running);

  edit(item => {
    item.title = 'Edited meanwhile';
  });
  await sync();
  assert.equal(drive.todos.items[0]!.title, 'Edited meanwhile');
  // Nothing changed: one light question, not the same file once more.
  drive.requests.length = 0;
  await sync();
  assert.deepEqual(drive.requests, ['GET drive-file']);

  line.resolve();
  await running;
  const { rev } = drive;
  await sync();
  assert.deepEqual([...drive.attachments], ['film']);
  assert.equal(drive.requests.filter(r => r === 'POST film').length, 0);
  // The other devices look for it now.
  assert.equal(drive.rev, rev + 1);
  assert.equal(transfer(), null);
});

test('"Sync now" tries a failed attachment at once', async t => {
  const { drive, edit, sync } = await setup(t, ['again']);
  drive.failing.add('again');
  edit(rename);
  assert.match((await sync())!, /^again\.mp4: /);
  drive.failing.clear();
  assert.equal(await sync(true), null);
  assert.deepEqual([...drive.attachments], ['again']);
});

test('a failed download does not keep the todos from Drive', async t => {
  const { drive, edit, sync } = await setup(t, []);
  drive.attachments.add('far');
  drive.failing.add('far');
  edit(item => {
    rename(item);
    item.attachments = [attachment('far')];
  });
  assert.equal(await sync(), 'far.mp4: Drive attachment download failed (500)');
  assert.equal(drive.todos.items[0]!.title, 'Edited here');
});

test('a removed attachment is no longer reported', async t => {
  const { drive, edit, sync } = await setup(t, ['gone']);
  drive.failing.add('gone');
  edit(rename);
  assert.match((await sync())!, /^gone\.mp4: /);
  edit(item => {
    item.attachments = [];
  });
  assert.equal(await sync(), null);
});
