import 'fake-indexeddb/auto';

import { filter, firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BlobSyncPeer } from '../../../sync/blob/peer';
import { DocSyncPeer } from '../../../sync/doc/peer';
import {
  IndexedDBBlobStorage,
  IndexedDBBlobSyncStorage,
  IndexedDBDocStorage,
  IndexedDBDocSyncStorage,
} from '../../idb';
import { FakeDrive } from './fake-drive';
import { closeAll, device, edit, read } from './helpers';

afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
});

let seq = 0;
/** The local storages of one computer; `sync` runs them against a Drive. */
async function computer(id: string) {
  const opts = {
    flavour: `copy-${++seq}`,
    type: 'workspace' as const,
    id,
  };
  const docs = new IndexedDBDocStorage(opts);
  const blobs = new IndexedDBBlobStorage(opts);
  const docSync = new IndexedDBDocSyncStorage(opts);
  const blobSync = new IndexedDBBlobSyncStorage(opts);
  docs.connection.connect();
  await docs.connection.waitForConnected();

  const syncDocs = async (drive: FakeDrive) => {
    const remote = await device(drive, 'pc', id);
    const peer = new DocSyncPeer('gdrive', docs, docSync, remote.doc);
    const stop = new AbortController();
    const running = peer.mainLoop(stop.signal);
    await firstValueFrom(peer.peerState$.pipe(filter(state => state.synced)));
    stop.abort();
    await running.catch(() => {});
    remote.doc.connection.disconnect(true);
  };
  const blobPeer = async (drive: FakeDrive) => {
    const remote = await device(drive, 'pc', id);
    return {
      remote,
      peer: new BlobSyncPeer('gdrive', blobs, remote.blob, blobSync),
    };
  };
  /** One upload round and one download round, as after opening a workspace. */
  const syncBlobs = async (drive: FakeDrive) => {
    const { peer, remote } = await blobPeer(drive);
    const stop = new AbortController();
    const uploads = peer.fullUploadLoop(stop.signal);
    await firstValueFrom(peer.peerState$.pipe(filter(s => !s.uploading)));
    await peer.fullDownload();
    // Let the round finish before it waits for the next one.
    await new Promise(resolve => setTimeout(resolve, 100));
    stop.abort();
    await uploads;
    remote.doc.connection.disconnect(true);
  };
  const keys = async () => (await blobs.list()).map(blob => blob.key);
  return { docs, docSync, blobs, syncDocs, blobPeer, syncBlobs, keys };
}

const photo = { key: 'photo', data: new Uint8Array([1, 2]), mime: 'image/png' };
const onDrive = (drive: FakeDrive, name = photo.key) =>
  [...drive.files.values()].filter(file => file.name === name).length;
const note = async (drive: FakeDrive, id: string) =>
  read(
    (await (await device(drive, 'other', id)).doc.getDocDiff('note'))?.missing
  );

describe('switching to another Google account', () => {
  it('uploads the attachments that the first account already has', async () => {
    const [a, b] = [new FakeDrive(), new FakeDrive()];
    const pc = await computer('blobs');
    await pc.blobs.set(photo);
    await pc.syncBlobs(a);
    expect(onDrive(a)).toBe(1);
    await pc.syncBlobs(b);
    expect(onDrive(b)).toBe(1);
  });

  it('sends an edit made on the second account to the first', async () => {
    const [a, b] = [new FakeDrive(), new FakeDrive()];
    const pc = await computer('docs');
    const first = edit(null, 'text', 'one').full;
    await pc.docs.pushDocUpdate({ docId: 'note', bin: first });
    await pc.syncDocs(a);
    await pc.syncDocs(b);
    const second = edit(first, 'text', 'two').full;
    await pc.docs.pushDocUpdate({ docId: 'note', bin: second });
    await pc.syncDocs(b);
    expect(await note(b, 'docs')).toEqual({ text: 'two' });
    expect(await note(a, 'docs')).toEqual({ text: 'one' });
    await pc.syncDocs(a);
    expect(await note(a, 'docs')).toEqual({ text: 'two' });
  });

  it('does not read everything again on the same account', async () => {
    const drive = new FakeDrive();
    const pc = await computer('same');
    await pc.docs.pushDocUpdate({
      docId: 'note',
      bin: edit(null, 'text', 'one').full,
    });
    await pc.syncDocs(drive);
    // The second start checks this device's own upload once.
    await pc.syncDocs(drive);
    const bodies = vi.spyOn(drive, 'fetch');
    await pc.syncDocs(drive);
    const read = bodies.mock.calls.filter(([url]) =>
      String(url).includes('alt=media')
    );
    expect(read).toEqual([]);
  });
});

describe('the Drive folder is trashed by hand while the app runs', () => {
  it('uploads the notes again to the new folder', async () => {
    const drive = new FakeDrive();
    const pc = await computer('trashed');
    for (const docId of ['note', 'other']) {
      const { full } = edit(null, 'text', docId);
      await pc.docs.pushDocUpdate({ docId, bin: full });
    }
    const remote = await device(drive, 'pc', 'trashed');
    const { connection } = remote.doc;
    connection.retryDelay = 1;
    const peer = new DocSyncPeer('gdrive', pc.docs, pc.docSync, remote.doc);
    const stop = new AbortController();
    const running = peer.mainLoop(stop.signal).catch(() => {});
    const onDrive = () =>
      [...drive.files.values()]
        .filter(file => !file.trashed && file.appProperties?.doc)
        .map(file => String(file.appProperties?.doc))
        .sort((a, b) => a.localeCompare(b));
    await vi.waitFor(() => expect(onDrive()).toEqual(['note', 'other']));

    drive.files.forEach(file => (file.trashed = true));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60_000);
    await connection.pollNow(undefined, true);
    await vi.waitFor(() => expect(onDrive()).toEqual(['note', 'other']), 9000);
    stop.abort();
    await running;
  }, 12_000);
});

describe('deleting an attachment for good', () => {
  it('deletes it on Drive, also when that was offline', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const drive = new FakeDrive();
    const pc = await computer('delete');
    await pc.blobs.set(photo);
    await pc.syncBlobs(drive);

    const { peer } = await pc.blobPeer(drive);
    drive.offline = true;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await pc.blobs.delete(photo.key, true);
    const deleting = peer.deleteBlob(photo.key);
    await vi.advanceTimersByTimeAsync(20_000);
    await deleting;
    vi.useRealTimers();
    drive.offline = false;
    expect(onDrive(drive)).toBe(1);

    await pc.syncBlobs(drive);
    expect(onDrive(drive)).toBe(0);
    expect(await pc.keys()).toEqual([]);
  });

  it('deletes it on Drive soon after the connection is back', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const drive = new FakeDrive();
    const pc = await computer('soon');
    await pc.blobs.set(photo);
    await pc.syncBlobs(drive);

    const { peer, remote } = await pc.blobPeer(drive);
    vi.spyOn(remote.blob, 'delete').mockRejectedValueOnce(new Error('offline'));
    await pc.blobs.delete(photo.key, true);
    await peer.deleteBlob(photo.key);
    expect(onDrive(drive)).toBe(1);

    const stop = new AbortController();
    const loop = peer.fullUploadLoop(stop.signal);
    await vi.waitFor(() => expect(onDrive(drive)).toBe(0), 3000);
    stop.abort();
    await loop;
  });

  it('is not undone by a device that still has the file', async () => {
    const drive = new FakeDrive();
    const [pc, laptop] = [await computer('two'), await computer('two')];
    await pc.blobs.set(photo);
    await pc.syncBlobs(drive);
    await laptop.syncBlobs(drive);
    expect(await laptop.keys()).toEqual([photo.key]);

    await pc.blobs.delete(photo.key, true);
    await (await pc.blobPeer(drive)).peer.deleteBlob(photo.key);
    expect(onDrive(drive)).toBe(0);
    await laptop.syncBlobs(drive);
    expect(onDrive(drive)).toBe(0);
  });

  it('keeps a file that was added again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const drive = new FakeDrive();
    const pc = await computer('again');
    await pc.blobs.set(photo);
    await pc.syncBlobs(drive);

    const { peer, remote } = await pc.blobPeer(drive);
    vi.spyOn(remote.blob, 'delete').mockRejectedValue(new Error('offline'));
    await pc.blobs.delete(photo.key, true);
    await peer.deleteBlob(photo.key);
    await pc.blobs.set(photo);
    await peer.uploadBlob(photo, true);
    await pc.syncBlobs(drive);
    expect(onDrive(drive)).toBe(1);
    expect(await pc.keys()).toEqual([photo.key]);
  });

  it('uploads a file again that another device deleted unseen', async () => {
    const drive = new FakeDrive();
    const pc = await device(drive, 'pc');
    const phone = await device(drive, 'phone');
    await pc.blob.set(photo);
    await phone.poll();
    await pc.blob.delete(photo.key, true);
    await phone.blob.set(photo);
    expect(onDrive(drive)).toBe(1);
  });
});
