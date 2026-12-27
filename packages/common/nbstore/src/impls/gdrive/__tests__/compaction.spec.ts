import 'fake-indexeddb/auto';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Doc as YDoc, encodeStateAsUpdate, encodeStateVector } from 'yjs';

import { tombstoneDriveDoc } from '../workspaces';
import { FakeDrive } from './fake-drive';
import { closeAll, device, edit, read } from './helpers';

afterEach(() => {
  closeAll();
  vi.useRealTimers();
});

describe('GDriveDocStorage deletes and compaction', () => {
  it('keeps a deletion marker when two offline deletes flush simultaneously', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'a');
    const b = await device(drive, 'b');
    const docId = 'deleted';
    await Promise.all(
      [a, b].map(d =>
        tombstoneDriveDoc(d.doc.connection.inner.client, 'ws1', docId)
      )
    );
    const stale = await device(drive, 'offline');
    expect(await stale.doc.getDeletedDocIds()).toContain(docId);
    await expect(
      stale.doc.pushDocUpdate({ docId, bin: edit(null, 'old', 'edit').full })
    ).rejects.toMatchObject({ name: 'DOC_DELETED' });
  });

  it('persists an offline deletion even if the snapshots folder is missing', async () => {
    const drive = new FakeDrive();
    const phone = await device(drive, 'phone');
    drive.files.delete(phone.doc.connection.inner.getFolders().snapshots);
    await tombstoneDriveDoc(
      phone.doc.connection.inner.client,
      'ws1',
      'offline-delete'
    );
    const desktop = await device(drive, 'desktop');
    expect(await desktop.doc.getDeletedDocIds()).toContain('offline-delete');
  });

  it('compaction keeps one snapshot per device and deletes old updates only', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const b = await device(drive, 'B');
    await a.doc.pushDocUpdate({
      docId: 'd1',
      bin: edit(null, 'k1', 'v1').full,
    });

    // Fresh update: compaction snapshots it but must keep the update file.
    await a.doc.getDoc('d1');
    const updatesFolder = [...drive.files.values()].find(
      f => f.name === 'updates'
    )!;
    const countUpdates = () =>
      [...drive.files.values()].filter(f =>
        f.parents.includes(updatesFolder.id)
      ).length;
    expect(countUpdates()).toBe(1);

    // Ten minutes later another compaction may delete it; B still gets the data.
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    await b.doc.pushDocUpdate({
      docId: 'd1',
      bin: edit(null, 'k2', 'v2').full,
    });
    await a.poll();
    await a.doc.getDoc('d1');
    expect(countUpdates()).toBe(1); // only B's fresh update is left
    await b.poll();
    expect(read((await b.doc.getDoc('d1'))?.bin)).toEqual({
      k1: 'v1',
      k2: 'v2',
    });
  });

  it('the writing device compacts its own pushes in the background', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const sweep = () =>
      (
        a.doc as unknown as { compactor: { sweep(): Promise<void> } }
      ).compactor.sweep();
    const updatesFolder = () =>
      [...drive.files.values()].find(f => f.name === 'updates')!;
    const countUpdates = () =>
      [...drive.files.values()].filter(f =>
        f.parents.includes(updatesFolder().id)
      ).length;
    let base: Uint8Array | null = null;
    for (let i = 0; i < 25; i++) {
      base = edit(base, `k${i}`, `v${i}`).full;
      await a.doc.pushDocUpdate({ docId: 'd1', bin: base });
    }
    await a.doc.pushDocUpdate({ docId: 'd2', bin: edit(null, 'x', 'y').full });

    await sweep(); // all fresh: nothing may be deleted yet
    expect(countUpdates()).toBe(26);

    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    await sweep();
    expect(countUpdates()).toBe(1); // d2 is under the threshold, left alone

    const b = await device(drive, 'B');
    const doc = read((await b.doc.getDoc('d1'))?.bin);
    expect(Object.keys(doc)).toHaveLength(25);
    expect(doc.k24).toBe('v24');
  });

  it('a delete-only edit survives compaction (state vector unchanged)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const ydoc = new YDoc();
    ydoc.getMap('m').set('keep', '1');
    ydoc.getMap('m').set('gone', '2');
    await a.doc.pushDocUpdate({ docId: 'd1', bin: encodeStateAsUpdate(ydoc) });
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    await a.doc.getDoc('d1'); // A's snapshot now holds both keys

    // Deleting adds no new items, so the state vector does not move.
    const before = encodeStateVector(ydoc);
    ydoc.getMap('m').delete('gone');
    await a.doc.pushDocUpdate({
      docId: 'd1',
      bin: encodeStateAsUpdate(ydoc, before),
    });
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    await a.doc.getDoc('d1'); // compaction deletes the delete-only update file

    const b = await device(drive, 'B');
    expect(read((await b.doc.getDoc('d1'))?.bin)).toEqual({ keep: '1' });
  });

  it('an unchanged doc does not upload its snapshot again', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    await a.doc.pushDocUpdate({ docId: 'd1', bin: edit(null, 'k', 'v').full });
    await a.doc.getDoc('d1');
    const before = drive.requests;
    await a.doc.getDoc('d1');
    expect(drive.requests - before).toBe(0);
  });
});
