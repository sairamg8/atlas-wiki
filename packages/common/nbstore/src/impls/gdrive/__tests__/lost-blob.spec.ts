import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BlobFrontend } from '../../../frontend/blob';
import { BlobSyncImpl } from '../../../sync/blob';
import { computer, copies, photo, two } from './blob-devices';
import { closeAll } from './helpers';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
});

type Computer = Awaited<ReturnType<typeof computer>>;

/** The app is started again and a doc shows the photo. */
async function show(pc: Computer) {
  const { remote } = await pc.start();
  const sync = new BlobSyncImpl(
    { local: pc.blobs, remotes: { gdrive: remote } },
    pc.marks
  );
  const shown = await new BlobFrontend(pc.blobs, sync).get(photo.key);
  await new Promise(resolve => setTimeout(resolve, 200));
  await sync.stop();
  return shown;
}

describe('a file that somebody deleted by hand on Drive', () => {
  const lose = async () => {
    const devices = await two();
    const { files } = devices.drive;
    for (const f of files.values())
      if (f.name === photo.key) files.delete(f.id);
    return devices;
  };

  it('goes up again when a doc shows it, so a new device gets it', async () => {
    const { drive, pc } = await lose();
    expect((await show(pc))?.key).toBe(photo.key);
    expect(copies(drive)).toBe(1);
    const phone = await computer(drive);
    await phone.restart();
    expect(await phone.keys()).toEqual([photo.key]);
  });

  it('stays away while no doc shows it', async () => {
    const { drive, pc, laptop } = await lose();
    await pc.restart();
    await laptop.restart();
    expect(copies(drive)).toBe(0);
  });

  it('is not uploaded twice while it is still there', async () => {
    const { drive, pc } = await two();
    pc.net.uploads = 0;
    await show(pc);
    expect(pc.net.uploads).toBe(0);
    expect(copies(drive)).toBe(1);
  });
});
