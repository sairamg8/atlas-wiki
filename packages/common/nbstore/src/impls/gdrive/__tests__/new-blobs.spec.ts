import { filter, firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { BlobSyncPeer } from '../../../sync/blob/peer';
import type { GDriveBlobStorage } from '../blob';
import { computer, file, photo, two } from './blob-devices';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** The next look at Drive, which comes on its own in the app. */
const look = (app: BlobSyncPeer) =>
  (app.remote as GDriveBlobStorage).connection.pollNow();

it('a file that another device adds arrives without a restart', async () => {
  const { pc, pcApp, laptop, laptopApp } = await two();
  await pc.add(pcApp, file('second'));
  await look(laptopApp);
  await laptop.round(laptopApp, false);
  expect(await laptop.keys()).toEqual([photo.key, 'second']);
});

it('it still arrives after a long time without a network', async () => {
  const { pc, pcApp, laptop, laptopApp } = await two();
  await pc.add(pcApp, file('second'));
  await look(laptopApp);
  laptop.net.offline = true;
  for (let i = 0; i < 4; i++) await laptop.round(laptopApp, false);
  expect(await laptop.keys()).toEqual([photo.key]);
  laptop.net.offline = false;
  await laptop.round(laptopApp, false);
  expect(await laptop.keys()).toEqual([photo.key, 'second']);
});

it('a file that cannot be loaded without a network says so in words', async () => {
  const { drive } = await two();
  const phone = await computer(drive);
  const app = phone.startOffline();
  await app.downloadBlob(photo.key).catch(() => {});
  const { errorMessage } = await firstValueFrom(
    app.blobPeerState$(photo.key).pipe(filter(state => !state.downloading))
  );
  expect(errorMessage).toContain('No connection to Google Drive');
});

it('with a full disk the same file is not fetched over and over', async () => {
  const { pc, pcApp, laptop, laptopApp } = await two();
  await pc.add(pcApp, file('second'));
  await look(laptopApp);
  const fetched = vi.spyOn(laptopApp.remote, 'get');
  const store = vi
    .spyOn(laptop.blobs, 'set')
    .mockRejectedValue(
      Object.assign(new Error('Unknown error'), { name: 'QuotaExceededError' })
    );
  for (let i = 0; i < 3; i++) await laptop.round(laptopApp, false);
  expect(fetched).toHaveBeenCalledTimes(1);

  store.mockRestore();
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 60_000);
  await laptop.round(laptopApp, false);
  expect(await laptop.keys()).toEqual([photo.key, 'second']);
});
