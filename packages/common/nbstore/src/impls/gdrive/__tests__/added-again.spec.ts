import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BlobSyncImpl } from '../../../sync/blob';
import { computer, copies, file, photo, two } from './blob-devices';
import { FakeDrive } from './fake-drive';
import { closeAll } from './helpers';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  closeAll();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a file added again while another device deletes it', () => {
  it('reaches Drive after the network is back, also without a restart', async () => {
    const { drive, pc, pcApp, laptop, laptopApp } = await two();
    laptop.net.offline = true;
    await laptop.add(laptopApp);
    await laptop.round(laptopApp, false);
    await pc.remove(pcApp);
    expect(copies(drive)).toBe(0);
    laptop.net.offline = false;
    await laptop.round(laptopApp);
    expect(copies(drive)).toBe(1);
  });

  it('reaches Drive when the app was started offline', async () => {
    const { drive, pc, pcApp, laptop } = await two();
    await laptop.add(laptop.startOffline());
    await pc.remove(pcApp);
    laptop.net.offline = false;
    await laptop.restart();
    expect(copies(drive)).toBe(1);
  });

  it('reaches Drive when it was added while signed out', async () => {
    const { drive, pc, pcApp, laptop } = await two();
    const signedOut = new BlobSyncImpl(
      { local: laptop.blobs, remotes: {} },
      laptop.marks
    );
    await signedOut.uploadBlob(photo, true);
    await pc.remove(pcApp);
    await laptop.restart();
    expect(copies(drive)).toBe(1);
  });

  it('is deleted on Drive after it was deleted while signed out', async () => {
    const { drive, pc, laptop } = await two();
    const signedOut = new BlobSyncImpl(
      { local: laptop.blobs, remotes: {} },
      laptop.marks
    );
    await laptop.blobs.delete(photo.key, true);
    await signedOut.deleteBlob(photo.key);
    await laptop.restart();
    expect(copies(drive)).toBe(0);
    expect(await laptop.keys()).toEqual([]);
    await pc.restart();
    expect(copies(drive)).toBe(0);
  });

  it('stays on Drive when it was deleted and added again while signed out', async () => {
    const { drive, laptop } = await two();
    const signedOut = new BlobSyncImpl(
      { local: laptop.blobs, remotes: {} },
      laptop.marks
    );
    await signedOut.deleteBlob(photo.key);
    await signedOut.uploadBlob(photo, true);
    await laptop.restart();
    expect(copies(drive)).toBe(1);
    // Deleting it once more, now signed in, works.
    await laptop.remove(await laptop.start());
    expect(copies(drive)).toBe(0);
  });

  it('stays deleted on a device that only has an older copy', async () => {
    const { drive, pc, laptop, laptopApp } = await two();
    // The PC added the file itself, the laptop deletes it.
    await laptop.remove(laptopApp);
    expect(copies(drive)).toBe(0);
    await pc.restart();
    await pc.restart();
    expect(copies(drive)).toBe(0);
  });
});

describe('a delete for good that waited for the network', () => {
  it('spares a file added on another device since, and brings it back', async () => {
    const { drive, pc, pcApp, laptop, laptopApp } = await two();
    pc.net.offline = true;
    await pc.remove(pcApp);
    await laptop.add(laptopApp);
    pc.net.offline = false;
    await pc.restart();
    expect(copies(drive)).toBe(1);
    expect(await pc.keys()).toEqual([photo.key]);

    // Nobody uses it any more: the next delete works.
    await pc.remove(await pc.start());
    expect(copies(drive)).toBe(0);
  });

  it('spares it also when the app was started offline', async () => {
    const { drive, pc, laptop, laptopApp } = await two();
    await pc.remove(pc.startOffline());
    await new Promise(resolve => setTimeout(resolve, 5));
    await laptop.add(laptopApp);
    pc.net.offline = false;
    await pc.restart();
    expect(copies(drive)).toBe(1);
  });

  it('still deletes every copy of a file that nobody added since', async () => {
    const drive = new FakeDrive();
    const [pc, laptop] = [await computer(drive), await computer(drive)];
    const apps = [await pc.start(), await laptop.start()];
    // Neither device knows about the other's upload yet.
    await pc.add(apps[0]);
    await laptop.add(apps[1]);
    expect(copies(drive)).toBe(2);
    const app = await pc.start();
    pc.net.offline = true;
    await pc.remove(app);
    pc.net.offline = false;
    await pc.restart();
    expect(copies(drive)).toBe(0);
    expect(await pc.keys()).toEqual([]);
  });

  it('still finishes a delete noted by an older version of the app', async () => {
    const { drive, pc } = await two();
    await pc.blobs.delete(photo.key, true);
    // Older versions stored the time of the delete.
    await pc.marks.setBlobUploadedAt('gdrive:deleted', photo.key, new Date());
    await pc.restart();
    expect(copies(drive)).toBe(0);
  });
});

describe('a full Drive', () => {
  /** Lets time pass in steps, with room for the storage to answer. */
  const minutes = async (n: number) => {
    for (let step = 0; step < n * 6; step++) {
      await vi.advanceTimersByTimeAsync(10_000);
      for (let i = 0; i < 20; i++) {
        await new Promise(resolve => setImmediate(resolve));
      }
    }
  };

  it('takes the files by itself once there is room', async () => {
    const drive = new FakeDrive();
    const pc = await computer(drive);
    await pc.blobs.set(file('big', 3000));
    await pc.blobs.set(file('small', 10));
    pc.net.freeBytes = 0;
    const app = await pc.start();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const stop = new AbortController();
    const loop = app.fullUploadLoop(stop.signal);
    const state = () => firstValueFrom(app.peerState$);
    await vi.waitFor(async () =>
      expect((await state()).overCapacity).toBe(true)
    );
    await minutes(20);
    // An hour of a full Drive must not cost much data.
    pc.net.uploads = 0;
    await minutes(60);
    expect(pc.net.uploads).toBeGreaterThan(5);
    expect(pc.net.uploads).toBeLessThan(15);

    // Some room: the small file goes, the big one keeps waiting.
    pc.net.freeBytes = 2000;
    await minutes(6);
    expect([copies(drive, 'small'), copies(drive, 'big')]).toEqual([1, 0]);
    expect((await state()).overCapacity).toBe(true);

    pc.net.freeBytes = Infinity;
    await minutes(6);
    expect(copies(drive, 'big')).toBe(1);
    expect(await state()).toMatchObject({ overCapacity: false, error: 0 });
    stop.abort();
    await loop;
  });
});
