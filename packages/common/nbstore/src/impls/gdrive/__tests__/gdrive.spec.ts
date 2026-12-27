import 'fake-indexeddb/auto';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { DriveClient } from '../drive-client';
import { listDriveWorkspaces, setDriveWorkspaceName } from '../workspaces';
import { FakeDrive } from './fake-drive';
import { closeAll, device, edit, read } from './helpers';

afterEach(() => {
  closeAll();
  vi.useRealTimers();
});

describe('GDriveDocStorage', () => {
  it('creates the folder tree once and shares it between devices', async () => {
    const drive = new FakeDrive();
    await device(drive, 'A');
    await device(drive, 'B');
    const folders = [...drive.files.values()].filter(f =>
      f.mimeType?.endsWith('folder')
    );
    expect(folders.map(f => f.name).sort()).toEqual([
      'Atlas Wiki Sync',
      'blobs',
      'snapshots',
      'updates',
      'ws1',
    ]);
  });

  it('retries once with a refreshed token on 401', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    drive.rejectNext401 = 1;
    await a.doc.pushDocUpdate({ docId: 'd1', bin: edit(null, 'k', 'v').full });
    expect(read((await a.doc.getDoc('d1'))?.bin)).toEqual({ k: 'v' });
  });
});

describe('GDriveBlobStorage', () => {
  it('stores a blob once and serves it to another device', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const b = await device(drive, 'B');
    const data = new Uint8Array([1, 2, 3, 250]);
    await a.blob.set({ key: 'hash1', data, mime: 'image/png' });
    await a.blob.set({ key: 'hash1', data, mime: 'image/png' });
    const got = await b.blob.get('hash1');
    expect(got?.data).toEqual(data);
    expect(got?.mime).toBe('image/png');
    expect((await b.blob.list()).map(x => x.key)).toEqual(['hash1']);
    expect(
      [...drive.files.values()].filter(f => f.name === 'hash1')
    ).toHaveLength(1);
  });
});

describe('Drive workspace discovery', () => {
  it('lists workspaces with the name another device saved', async () => {
    const drive = new FakeDrive();
    await device(drive, 'A', 'ws-notes');
    const client = new DriveClient({
      getAccessToken: async () => 'token',
      fetch: drive.fetch,
    });
    await setDriveWorkspaceName(client, 'ws-notes', 'My notes');
    const list = await listDriveWorkspaces(client);
    expect(list.map(w => [w.id, w.name])).toEqual([['ws-notes', 'My notes']]);
  });

  it.each([
    // The field for the name allows 64 characters. Drive has room for 115 bytes.
    ['W'.repeat(64), 'W'.repeat(64)],
    // Three bytes a letter: 38 of them fit.
    ['క'.repeat(64), 'క'.repeat(38)],
    // A letter keeps its vowel sign, and a family its members.
    ['कि'.repeat(32), 'कि'.repeat(19)],
    ['👨‍👩‍👧'.repeat(8), '👨‍👩‍👧'.repeat(6)],
  ])('L12 the long name "%s" reaches Drive', async (name, saved) => {
    const drive = new FakeDrive();
    const client = new DriveClient({
      getAccessToken: async () => 'token',
      fetch: drive.fetch,
    });
    await setDriveWorkspaceName(client, 'ws-notes', name);
    expect((await listDriveWorkspaces(client))[0].name).toBe(saved);
  });
});
