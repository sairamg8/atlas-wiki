import 'fake-indexeddb/auto';

import { BehaviorSubject, filter, firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DocSyncPeer } from '../../../sync/doc/peer';
import { IndexedDBDocStorage, IndexedDBDocSyncStorage } from '../../idb';
import { FakeDrive } from './fake-drive';
import { closeAll, device, edit, read } from './helpers';

afterEach(() => {
  closeAll();
  vi.useRealTimers();
});

describe('GDriveDocStorage live sync between devices', () => {
  it('recovers a missed live update on reopen even after a newer update arrived', async () => {
    const drive = new FakeDrive();
    const id = 'interrupted-sync';
    const docId = 'existing';
    const desktop = await device(drive, 'desktop', id);
    const push = (key: string) =>
      desktop.doc.pushDocUpdate({
        docId,
        bin: edit(null, key, 'yes').full,
      });
    await push('base');
    const opts = { flavour: 'drive-test', type: 'workspace' as const, id };
    const local = new IndexedDBDocStorage(opts);
    const metadata = new IndexedDBDocSyncStorage(opts);
    local.connection.connect();
    await local.connection.waitForConnected();
    const run = async (interrupt: boolean) => {
      const phone = await device(drive, 'phone', id);
      const peer = new DocSyncPeer('drive', local, metadata, phone.doc);
      const stop = new AbortController();
      const done = firstValueFrom(peer.peerState$.pipe(filter(s => s.synced)));
      const running = peer.mainLoop(stop.signal);
      try {
        await done;
        if (!interrupt) return;
        await push('missed');
        await push('newest');
        vi.spyOn(
          phone.doc.connection.inner.client,
          'download'
        ).mockRejectedValueOnce(new Error('Interrupted'));
        await expect(phone.poll()).rejects.toThrow('Interrupted');
        await vi.waitFor(async () => {
          const persisted = await local.getDoc(docId);
          expect(read(persisted?.bin)).toEqual({ base: 'yes', newest: 'yes' });
          const pushed = await metadata.getPeerPushedClock('drive', docId);
          expect(pushed?.timestamp).toEqual(persisted?.timestamp);
        });
      } finally {
        stop.abort();
        await running;
      }
    };
    try {
      await run(true);
      await run(false);
      expect(read((await local.getDoc(docId))?.bin)).toEqual({
        base: 'yes',
        missed: 'yes',
        newest: 'yes',
      });
    } finally {
      local.connection.disconnect(true);
    }
  });

  it('discovers a late upload from a device which never saw the newer client clock', async () => {
    const drive = new FakeDrive();
    const phone = await device(drive, 'phone');
    const desktop = await device(drive, 'desktop');
    const docId = 'offline';
    const first = await desktop.doc.pushDocUpdate({
      docId,
      bin: edit(null, 'fromDesktop', 'a').full,
    });
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() - 3_600_000);
    try {
      // The phone has not polled since the desktop edited the doc.
      await phone.doc.pushDocUpdate({
        docId,
        bin: edit(null, 'fromPhone', 'b').full,
      });
    } finally {
      clock.mockRestore();
    }
    // A device reopening the workspace has no live update notifications.
    const reopened = await device(drive, 'reader');
    const changed = await reopened.doc.getDocTimestamps(first.timestamp);
    expect(changed[docId]?.getTime()).toBeGreaterThan(
      first.timestamp.getTime()
    );
    const record = await reopened.doc.getDocDiff(docId);
    expect(record?.timestamp).toEqual(changed[docId]);
    expect(read(record?.missing)).toEqual({ fromDesktop: 'a', fromPhone: 'b' });
  });

  it('invalidates a cached snapshot rewritten at the same logical clock', async () => {
    const drive = new FakeDrive();
    const desktop = await device(drive, 'desktop');
    const docId = 'compacted';
    await desktop.doc.pushDocUpdate({
      docId,
      bin: edit(null, 'first', 'one').full,
    });
    const snapshot = await desktop.doc.getDoc(docId);
    const phone = await device(drive, 'phone');
    await phone.doc.getDocDiff(docId);
    const file = [...drive.files.values()].find(f =>
      f.name.endsWith('.ysnapshot')
    )!;
    await desktop.doc.connection.inner.client.updateContent(
      file.id,
      edit(snapshot!.bin, 'second', 'two').full,
      file.appProperties!
    );
    const changed = vi.fn();
    const off = phone.doc.subscribeDocUpdate(changed);
    await phone.poll();
    off();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(read((await phone.doc.getDocDiff(docId))?.missing).second).toBe(
      'two'
    );
  });

  it('immediately pulls changes when a worker host comes back into view', async () => {
    const drive = new FakeDrive();
    const hidden = new BehaviorSubject(false);
    const phone = await device(drive, 'phone', 'ws1', hidden);
    const desktop = await device(drive, 'desktop');
    const poll = vi.spyOn(phone.doc.connection, 'pollNow');
    hidden.next(true);
    await desktop.doc.pushDocUpdate({
      docId: 'away',
      bin: edit(null, 'text', 'new').full,
    });
    expect(poll).not.toHaveBeenCalled();
    hidden.next(false);
    expect(poll).toHaveBeenCalledTimes(1);
    await poll.mock.results[0].value;
    expect(read((await phone.doc.getDocDiff('away'))?.missing)).toEqual({
      text: 'new',
    });
    phone.doc.connection.disconnect(true);
    expect(hidden.observed).toBe(false);
  });

  it('a pushed update reaches another device and fires an update event', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const b = await device(drive, 'B');
    const events: string[] = [];
    b.doc.subscribeDocUpdate(u => events.push(JSON.stringify(read(u.bin))));

    await a.doc.pushDocUpdate({ docId: 'd1', bin: edit(null, 'x', '1').full });
    await b.poll();
    await vi.waitFor(() => expect(events).toEqual(['{"x":"1"}']));

    const docOnB = await b.doc.getDoc('d1');
    expect(read(docOnB?.bin)).toEqual({ x: '1' });
    expect(Object.keys(await b.doc.getDocTimestamps())).toEqual(['d1']);
  });

  it('offline edits from two devices both survive (no conflicts)', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const b = await device(drive, 'B');
    await a.doc.pushDocUpdate({
      docId: 'd1',
      bin: edit(null, 'fromA', 'a').full,
    });
    await b.doc.pushDocUpdate({
      docId: 'd1',
      bin: edit(null, 'fromB', 'b').full,
    });
    await a.poll();
    await b.poll();
    const onA = read((await a.doc.getDoc('d1'))?.bin);
    const onB = read((await b.doc.getDoc('d1'))?.bin);
    expect(onA).toEqual({ fromA: 'a', fromB: 'b' });
    expect(onB).toEqual(onA);
  });

  it('a device whose clock runs behind still moves the doc clock forward', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const b = await device(drive, 'B');
    const fromA = await a.doc.pushDocUpdate({
      docId: 'd1',
      bin: edit(null, 'x', '1').full,
    });
    await b.poll();
    const real = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(real - 60 * 60 * 1000);
    const fromB = await b.doc.pushDocUpdate({
      docId: 'd1',
      bin: edit(null, 'y', '2').full,
    });
    clock.mockRestore();
    // A pulls d1 only if its clock passes what A already has.
    expect(fromB.timestamp.getTime()).toBeGreaterThan(
      fromA.timestamp.getTime()
    );
  });

  it('a device whose clock runs ahead of Google still sees new files', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const b = await device(drive, 'B');
    const events: string[] = [];
    a.doc.subscribeDocUpdate(u => events.push(JSON.stringify(read(u.bin))));
    const realNow = Date.now.bind(Date);
    const clock = vi.spyOn(Date, 'now');
    clock.mockImplementation(() => realNow() + 10 * 60 * 1000);
    await a.poll();
    clock.mockImplementation(() => realNow());
    await b.doc.pushDocUpdate({ docId: 'd1', bin: edit(null, 'x', '1').full });
    clock.mockImplementation(() => realNow() + 10 * 60 * 1000);
    await a.poll();
    clock.mockRestore();
    await vi.waitFor(() => expect(events).toEqual(['{"x":"1"}']));
  });
});
