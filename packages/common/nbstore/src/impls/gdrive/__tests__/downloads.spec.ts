import 'fake-indexeddb/auto';

import { filter, firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Doc as YDoc, encodeStateAsUpdate, encodeStateVector } from 'yjs';

import { DocSyncPeer } from '../../../sync/doc/peer';
import { IndexedDBDocStorage, IndexedDBDocSyncStorage } from '../../idb';
import { FakeDrive } from './fake-drive';
import { closeAll, device, edit, read } from './helpers';

afterEach(() => {
  closeAll();
  vi.useRealTimers();
});

describe('GDriveDocStorage downloads and reopen', () => {
  it('recovers a partial body even when both device checkpoints look current', async () => {
    const drive = new FakeDrive();
    const id = 'partial-workspace';
    const desktop = await device(drive, 'desktop', id);
    const docId = 'observations';
    const body = new YDoc();
    body.getMap('m').set('root', 'page');
    const vector = encodeStateVector(body);
    body.getMap('m').set('text', 'desktop');
    const remoteClock = await desktop.doc.pushDocUpdate({
      docId,
      bin: encodeStateAsUpdate(body),
    });
    const phone = await device(drive, 'phone', id);
    const opts = { flavour: 'drive-test', type: 'workspace' as const, id };
    const local = new IndexedDBDocStorage(opts);
    const metadata = new IndexedDBDocSyncStorage(opts);
    local.connection.connect();
    await local.connection.waitForConnected();
    const controller = new AbortController();
    let running: Promise<void> | undefined;
    try {
      // Only the later update reached this device. It depends on the root.
      const localClock = await local.pushDocUpdate({
        docId,
        bin: encodeStateAsUpdate(body, vector),
      });
      await metadata.setPeerPushedClock('drive', localClock);
      await metadata.setPeerPulledRemoteClock('drive:verified-v1', remoteClock);
      const peer = new DocSyncPeer('drive', local, metadata, phone.doc);
      peer.addPriority(docId, 100);
      const synced = firstValueFrom(
        peer.peerState$.pipe(filter(s => s.synced))
      );
      const pull = vi.spyOn(phone.doc, 'getDocDiff');
      running = peer.mainLoop(controller.signal);
      await synced;
      expect(pull).not.toHaveBeenCalled();
      expect(read((await local.getDoc(docId))?.bin)).toEqual({});
      await peer.retryDoc(docId);
      await vi.waitFor(async () => {
        expect(read((await local.getDoc(docId))?.bin)).toEqual({
          root: 'page',
          text: 'desktop',
        });
      });
      expect(pull).toHaveBeenCalledTimes(1);
    } finally {
      controller.abort();
      await running;
      local.connection.disconnect(true);
    }
  });

  it('waits for incoming bytes and retries a failed download on the next sync', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const b = await device(drive, 'B');
    const states: (string | null)[] = [];
    const off = b.doc.subscribePollError(message => states.push(message));
    const updates: string[] = [];
    const stop = b.doc.subscribeDocUpdate(update => updates.push(update.docId));
    await a.doc.pushDocUpdate({
      docId: 'incoming',
      bin: edit(null, 'key', 'value').full,
    });
    vi.spyOn(b.doc.connection.inner.client, 'download').mockRejectedValueOnce(
      new Error('Interrupted')
    );
    await expect(b.doc.refreshDocIndex()).rejects.toThrow('Interrupted');
    expect(updates).toEqual([]);
    await Promise.all([b.doc.refreshDocIndex(), b.doc.refreshDocIndex()]);
    expect(updates).toEqual(['incoming']);
    expect(states).toEqual([null, 'Interrupted', null]);
    stop();
    off();
  });

  it('opens an existing workspace with one child-folder listing', async () => {
    const drive = new FakeDrive();
    await device(drive, 'A');
    const before = drive.requests;
    await device(drive, 'B');
    // Root, workspace, children, then the three parallel file lists.
    expect(drive.requests - before).toBe(6);
  });

  it('pulls updates without waiting for snapshot uploads or deletes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    for (let i = 0; i < 25; i++) {
      await a.doc.pushDocUpdate({
        docId: 'd',
        bin: edit(null, String(i), 'v').full,
      });
    }
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    const b = await device(drive, 'B');
    const before = drive.requests;
    const result = await b.doc.getDocDiff('d');
    expect(Object.keys(read(result?.missing))).toHaveLength(25);
    expect(drive.requests - before).toBe(25);
  });

  it('overlaps downloads across documents and reuses them for foreground reads', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    const ids = Array.from({ length: 12 }, (_, i) => 'doc' + i);
    for (const id of ids) {
      await a.doc.pushDocUpdate({ docId: id, bin: edit(null, id, 'ok').full });
    }
    const b = await device(drive, 'B');
    const client = b.doc.connection.inner.client;
    const download = client.download.bind(client);
    let active = 0;
    let peak = 0;
    const fetch = vi.spyOn(client, 'download').mockImplementation(async id => {
      active++;
      peak = Math.max(peak, active);
      try {
        return await download(id);
      } finally {
        active--;
      }
    });
    b.doc.prefetchDocs(ids, new AbortController().signal);
    for (const id of ids) {
      expect(read((await b.doc.getDocDiff(id))?.missing)).toEqual({
        [id]: 'ok',
      });
    }
    expect(peak).toBe(4);
    expect(fetch).toHaveBeenCalledTimes(ids.length);

    // A backlog after backgrounding must have the same concurrency bound.
    peak = 0;
    for (const id of ids) {
      await a.doc.pushDocUpdate({
        docId: id,
        bin: edit(null, 'next', 'yes').full,
      });
    }
    await b.poll();
    expect(peak).toBe(4);
    expect(fetch).toHaveBeenCalledTimes(ids.length * 2);
  });

  it('queues the root before reporting synced and skips per-doc checks on reopen', async () => {
    const drive = new FakeDrive();
    const a = await device(drive, 'A');
    for (const id of ['z', 'ws1', 'b']) {
      await a.doc.pushDocUpdate({ docId: id, bin: edit(null, id, 'v').full });
    }
    const b = await device(drive, 'B');
    const opts = {
      flavour: 'drive-test',
      type: 'workspace' as const,
      id: 'ws1',
    };
    const local = new IndexedDBDocStorage(opts);
    const metadata = new IndexedDBDocSyncStorage(opts);
    local.connection.connect();
    await local.connection.waitForConnected();
    const sync = async () => {
      const peer = new DocSyncPeer('drive', local, metadata, b.doc);
      peer.addPriority('ws1', 100);
      const controller = new AbortController();
      const done = firstValueFrom(peer.peerState$.pipe(filter(s => s.synced)));
      const running = peer.mainLoop(controller.signal);
      try {
        expect((await done).total).toBe(3);
      } finally {
        controller.abort();
        await running;
      }
    };
    try {
      const warm = vi.spyOn(b.doc, 'prefetchDocs');
      const pull = vi.spyOn(b.doc, 'getDocDiff');
      const saveClock = vi.spyOn(metadata, 'setPeerRemoteClock');
      const timestamp = vi.spyOn(local, 'getDocTimestamp');
      const pushed = vi.spyOn(metadata, 'getPeerPushedClock');
      const pulled = vi.spyOn(metadata, 'getPeerPulledRemoteClock');
      await sync();
      expect(timestamp).not.toHaveBeenCalled();
      expect(pushed).not.toHaveBeenCalled();
      expect(pulled).not.toHaveBeenCalled();
      expect(warm.mock.calls[0][0][0]).toBe('ws1');
      expect(pull.mock.calls[0][0]).toBe('ws1');
      // Only which Drive copy the marks belong to, nothing per doc.
      expect(saveClock.mock.calls.map(([peer]) => peer)).toEqual([
        'drive:owner',
      ]);
      expect(read((await local.getDoc('ws1'))?.bin)).toEqual({ ws1: 'v' });
      const before = drive.requests;
      await sync();
      expect(timestamp).not.toHaveBeenCalled();
      expect(drive.requests).toBe(before);
      // A cached maximum for a different doc must never hide a new edit.
      await metadata.setPeerRemoteClock('drive', {
        docId: 'z',
        timestamp: new Date(Date.now() + 100000),
      });
      await a.doc.pushDocUpdate({
        docId: 'b',
        bin: edit(null, 'changed', 'y').full,
      });
      await b.poll();
      await local.pushDocUpdate({
        docId: 'z',
        bin: edit(null, 'local', 'yes').full,
      });
      await sync();
      expect(read((await local.getDoc('b'))?.bin).changed).toBe('y');
      expect(read((await b.doc.getDocDiff('z'))?.missing).local).toBe('yes');
    } finally {
      local.connection.disconnect(true);
    }
  });
});
