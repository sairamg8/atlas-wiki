import { describe, expect, it } from 'vitest';

import { GDRIVE_OLD_ROOT_FOLDER_NAME, GDRIVE_ROOT_FOLDER_NAME } from '../api';
import { DriveClient } from '../drive-client';
import { ensureDriveFolder, findOrCreateDriveFolder } from '../folders';
import { FakeDrive } from './fake-drive';

const client = (drive: FakeDrive) =>
  new DriveClient({
    getAccessToken: async () => 'token',
    fetch: drive.fetch,
  });

const folders = (drive: FakeDrive, name: string) =>
  [...drive.files.values()].filter(
    f => f.name === name && f.mimeType?.endsWith('folder')
  );

describe('Drive folder find-or-create', () => {
  it('goes on with the folder that has the name of version 1.0.2', async () => {
    const drive = new FakeDrive();
    const c = client(drive);
    const old = await c.createFolder(GDRIVE_OLD_ROOT_FOLDER_NAME, null);
    expect(await ensureDriveFolder(c, GDRIVE_ROOT_FOLDER_NAME, null)).toBe(
      old.id
    );
    // A device with 1.0.2 looks for the old name only, so it has to stay.
    expect(drive.files.get(old.id)?.name).toBe(GDRIVE_OLD_ROOT_FOLDER_NAME);
    expect(folders(drive, GDRIVE_ROOT_FOLDER_NAME)).toHaveLength(0);
  });

  it('brings both names together where a device with 1.0.2 sees them', async () => {
    const drive = new FakeDrive();
    const c = client(drive);
    // The account was new, then a device with the older version joined.
    const renamed = await c.createFolder(GDRIVE_ROOT_FOLDER_NAME, null);
    const ws = await c.createFolder('ws1', renamed.id);
    const old = await c.createFolder(GDRIVE_OLD_ROOT_FOLDER_NAME, null);
    expect(await ensureDriveFolder(c, GDRIVE_ROOT_FOLDER_NAME, null)).toBe(
      old.id
    );
    expect(drive.files.has(renamed.id)).toBe(false);
    expect(drive.files.get(ws.id)?.parents).toEqual([old.id]);
  });

  it('knows the old name only for the folder of all workspaces', async () => {
    const drive = new FakeDrive();
    const c = client(drive);
    const root = await ensureDriveFolder(c, GDRIVE_ROOT_FOLDER_NAME, null);
    const inside = await c.createFolder(GDRIVE_OLD_ROOT_FOLDER_NAME, root);
    expect(
      await findOrCreateDriveFolder(c, GDRIVE_ROOT_FOLDER_NAME, root)
    ).not.toBe(inside.id);
  });

  it('two callers creating at the same moment end with one folder', async () => {
    const drive = new FakeDrive();
    // Separate clients = separate processes/devices: no shared in-flight lookup.
    const ids = await Promise.all([
      findOrCreateDriveFolder(client(drive), GDRIVE_ROOT_FOLDER_NAME, null),
      findOrCreateDriveFolder(client(drive), GDRIVE_ROOT_FOLDER_NAME, null),
      findOrCreateDriveFolder(client(drive), GDRIVE_ROOT_FOLDER_NAME, null),
    ]);
    expect(new Set(ids).size).toBe(1);
    expect(folders(drive, GDRIVE_ROOT_FOLDER_NAME)).toHaveLength(1);
  });

  it('merges existing duplicate trees into the oldest, keeping every file', async () => {
    const drive = new FakeDrive();
    const c = client(drive);
    // Three roots, as the first sign-in race left them.
    const roots = [
      await c.createFolder(GDRIVE_ROOT_FOLDER_NAME, null),
      await c.createFolder(GDRIVE_ROOT_FOLDER_NAME, null),
      await c.createFolder(GDRIVE_ROOT_FOLDER_NAME, null),
    ];
    for (const [i, root] of roots.entries()) {
      const ws = await c.createFolder('ws1', root.id, {
        atlasWorkspace: 'ws1',
      });
      const updates = await c.createFolder('updates', ws.id);
      await c.upload(
        {
          name: `u${i}`,
          parentId: updates.id,
          appProperties: { doc: 'd', ts: String(i + 1), dev: 'A' },
        },
        new Uint8Array([i])
      );
    }

    const root = await ensureDriveFolder(c, GDRIVE_ROOT_FOLDER_NAME, null);
    expect(root).toBe(roots[0].id);
    expect(folders(drive, GDRIVE_ROOT_FOLDER_NAME)).toHaveLength(1);
    expect(folders(drive, 'ws1')).toHaveLength(1);
    expect(folders(drive, 'updates')).toHaveLength(1);
    const [updates] = folders(drive, 'updates');
    const files = [...drive.files.values()].filter(f =>
      f.parents.includes(updates.id)
    );
    expect(files.map(f => f.name).sort()).toEqual(['u0', 'u1', 'u2']);
  });

  it('shares one lookup between callers in the same process', async () => {
    const drive = new FakeDrive();
    const c = client(drive);
    const [a, b] = await Promise.all([
      ensureDriveFolder(c, 'x', null),
      ensureDriveFolder(c, 'x', null),
    ]);
    expect(a).toBe(b);
    expect(folders(drive, 'x')).toHaveLength(1);
  });
});
