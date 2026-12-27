import 'fake-indexeddb/auto';

import { filter, firstValueFrom } from 'rxjs';
import { expect, vi } from 'vitest';

import { BlobSyncPeer } from '../../../sync/blob/peer';
import { IndexedDBBlobStorage, IndexedDBBlobSyncStorage } from '../../idb';
import { bindGDriveApis } from '../api';
import { GDriveBlobStorage } from '../blob';
import { FakeDrive } from './fake-drive';
import { device } from './helpers';

/** Devices with real blob stores that share one simulated Drive. */

export const file = (key: string, size = 2) => ({
  key,
  data: new Uint8Array(size),
  mime: 'image/png',
});
export const photo = file('photo');
export const copies = (drive: FakeDrive, key = photo.key) =>
  [...drive.files.values()].filter(f => f.name === key).length;

let seq = 0;
/** One device with its own network, on a Drive that it shares with others. */
export async function computer(drive: FakeDrive) {
  const id = 'ws1';
  const name = `pc${++seq}`;
  const opts = { flavour: name, type: 'workspace' as const, id };
  const blobs = new IndexedDBBlobStorage(opts);
  const marks = new IndexedDBBlobSyncStorage(opts);
  for (const { connection } of [blobs, marks]) {
    connection.connect();
    await connection.waitForConnected();
  }
  const net = { offline: false, freeBytes: Infinity, uploads: 0 };
  const link = {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      if (net.offline) throw new TypeError('Failed to fetch');
      if (String(input).includes('/upload/')) {
        net.uploads++;
        if (((init?.body as Blob | undefined)?.size ?? 0) > net.freeBytes) {
          return new Response('storageQuotaExceeded', { status: 403 });
        }
      }
      return drive.fetch(input, init);
    },
  } as FakeDrive;
  /** The app is started again: new connection, new sync peer. */
  const start = async () => {
    const remote = await device(link, name, id);
    return new BlobSyncPeer('gdrive', blobs, remote.blob, marks);
  };
  /** The app is started without a network and never gets to Drive. */
  const startOffline = () => {
    net.offline = true;
    bindGDriveApis(
      {
        getAccessToken: async () => 'token',
        getDeviceId: async () => name,
        fetch: link.fetch,
      },
      name
    );
    const remote = new GDriveBlobStorage({ id, shareScope: name });
    return new BlobSyncPeer('gdrive', blobs, remote, marks);
  };
  /** One pass of the upload loop, then one download pass. */
  const round = async (peer: BlobSyncPeer, download = true) => {
    const stop = new AbortController();
    const loop = peer.fullUploadLoop(stop.signal);
    await firstValueFrom(peer.peerState$.pipe(filter(s => !s.uploading)));
    if (download) await peer.fullDownload();
    await new Promise(resolve => setTimeout(resolve, 100));
    stop.abort();
    await loop;
  };
  const restart = async () => round(await start());
  const add = async (peer: BlobSyncPeer, blob = photo) => {
    await blobs.set(blob);
    await hurry(peer.uploadBlob(blob, true));
  };
  const remove = async (peer: BlobSyncPeer) => {
    await blobs.delete(photo.key, true);
    await hurry(peer.deleteBlob(photo.key));
  };
  const keys = async () => (await blobs.list()).map(blob => blob.key);
  return {
    blobs,
    marks,
    net,
    start,
    startOffline,
    round,
    restart,
    add,
    remove,
    keys,
  };
}

/** Runs an action whose retries wait on timers. */
async function hurry(action: Promise<unknown>) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  let busy = true;
  const done = action.catch(() => {}).finally(() => (busy = false));
  while (busy) {
    await vi.advanceTimersByTimeAsync(5000);
    await new Promise(resolve => setImmediate(resolve));
  }
  await done;
  vi.useRealTimers();
}

/** Two devices that both have the photo from Drive. */
export async function two() {
  const drive = new FakeDrive();
  const pc = await computer(drive);
  const laptop = await computer(drive);
  const pcApp = await pc.start();
  await pc.add(pcApp);
  await pc.round(pcApp);
  const laptopApp = await laptop.start();
  await laptop.round(laptopApp);
  expect(await laptop.keys()).toEqual([photo.key]);
  return { drive, pc, pcApp, laptop, laptopApp };
}
