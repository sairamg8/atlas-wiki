import 'fake-indexeddb/auto';

import { map, NEVER } from 'rxjs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Doc as YDoc } from 'yjs';

import { BlobFrontend, DocFrontend } from '../frontend';
import { IndexedDBBlobStorage, IndexedDBDocStorage } from '../impls/idb';
import type { BlobSync } from '../sync/blob';
import { DocSyncImpl } from '../sync/doc';

const photo = { key: 'photo', data: new Uint8Array([1, 2]), mime: 'image/png' };

const sync = {
  state$: NEVER,
  uploadBlob: async () => true,
  restoreBlob: async () => {},
  downloadBlob: async () => {},
} as unknown as BlobSync;

async function openStorage(id: string) {
  const storage = new IndexedDBBlobStorage({
    id,
    flavour: 'a',
    type: 'workspace',
  });
  storage.connection.connect();
  await storage.connection.waitForConnected();
  return storage;
}

/** Browsers take each piece first and refuse it all at the end. */
function fillDisk() {
  const put = IDBObjectStore.prototype.put;
  return vi
    .spyOn(IDBObjectStore.prototype, 'put')
    .mockImplementation(function (this: IDBObjectStore, value) {
      const request = put.call(this, value);
      if (this.name === 'blobData') {
        request.addEventListener('success', () => this.transaction.abort());
      }
      return request;
    });
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

test('a file that the disk refuses is not reported as saved', async () => {
  const storage = await openStorage('refused');
  const disk = fillDisk();
  await expect(storage.set(photo)).rejects.toThrow();
  disk.mockRestore();
  expect(await storage.get('photo')).toBeNull();
});

test('a picture added to a full disk is shown, and saved once there is room', async () => {
  const storage = await openStorage('waits');
  const frontend = new BlobFrontend(storage, sync, 20);
  const told: (string | null)[] = [];
  const watching = frontend.saveError$.subscribe(error => told.push(error));

  const set = vi
    .spyOn(storage, 'set')
    .mockRejectedValue(
      Object.assign(new Error('Unknown error'), { name: 'QuotaExceededError' })
    );
  await frontend.set(photo);
  expect((await frontend.get('photo'))?.data).toEqual(photo.data);
  expect(told.at(-1)).toBe('The storage of this device is full');
  await vi.waitFor(() => expect(set.mock.calls.length).toBeGreaterThan(2));

  set.mockRestore();
  await vi.waitFor(async () =>
    expect((await storage.get('photo'))?.data).toEqual(photo.data)
  );
  await vi.waitFor(() => expect(told.at(-1)).toBeNull());
  watching.unsubscribe();
});

test('the message about a full disk stays while each retry fails', async () => {
  const storage = new IndexedDBDocStorage({
    id: 'steady',
    flavour: 'a',
    type: 'workspace',
  });
  storage.connection.connect();
  await storage.connection.waitForConnected();
  const frontend = new DocFrontend(storage, DocSyncImpl.dummy);
  frontend.start();
  const told: (string | null)[] = [];
  const watching = frontend.state$
    .pipe(map(state => state.saveError))
    .subscribe(error => told.push(error));

  const push = vi
    .spyOn(storage, 'pushDocUpdate')
    .mockImplementation(async () => {
      await new Promise(resolve => setTimeout(resolve, 300));
      throw Object.assign(new Error('x'), { name: 'QuotaExceededError' });
    });
  const note = new YDoc({ guid: 'note' });
  frontend.connectDoc(note);
  await frontend.waitForDocLoaded('note');
  note.getMap('test').set('a', 1);
  await vi.waitFor(() => expect(push.mock.calls.length).toBe(3), 8000);
  const first = told.findIndex(error => error !== null);
  expect(first).toBeGreaterThan(-1);
  expect(told.slice(first)).not.toContain(null);
  watching.unsubscribe();
  frontend.stop();
}, 10_000);
