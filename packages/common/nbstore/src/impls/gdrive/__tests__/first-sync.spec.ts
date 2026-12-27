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

describe('GDriveDocStorage first sync and repair', () => {
  it.each(['before', 'after'])(
    'holds an incomplete first edit made %s connecting until the history arrives',
    async timing => {
      const drive = new FakeDrive();
      const id = 'partial-first-upload-' + timing;
      const docId = 'note';
      const phone = await device(drive, 'phone', id);
      const opts = { flavour: 'drive-test', type: 'workspace' as const, id };
      const local = new IndexedDBDocStorage(opts);
      const metadata = new IndexedDBDocSyncStorage(opts);
      local.connection.connect();
      await local.connection.waitForConnected();
      const body = new YDoc();
      body.getMap('m').set('root', 'page');
      const base = encodeStateAsUpdate(body);
      const vector = encodeStateVector(body);
      body.getMap('m').set('text', 'offline edit');
      const tail = { docId, bin: encodeStateAsUpdate(body, vector) };
      if (timing === 'before') await local.pushDocUpdate(tail);
      await local.pushDocUpdate({
        docId: 'other',
        bin: edit(null, 'text', 'ready').full,
      });
      const peer = new DocSyncPeer('drive', local, metadata, phone.doc);
      const stop = new AbortController();
      peer.addPriority(docId, 100);
      const running = peer.mainLoop(stop.signal);
      try {
        if (timing === 'after') {
          await firstValueFrom(peer.peerState$.pipe(filter(s => s.synced)));
          await local.pushDocUpdate(tail);
        }
        const settled = firstValueFrom(
          peer.peerState$.pipe(
            filter(s => s.synced || (!s.syncing && !!s.error))
          )
        );
        expect((await settled).error?.name).toBe('DOC_INCOMPLETE');
        expect(await phone.doc.getDocDiff(docId)).toBeNull();
        expect(await metadata.getPeerPushedClock('drive', docId)).toBeNull();
        expect(read((await phone.doc.getDocDiff('other'))?.missing)).toEqual({
          text: 'ready',
        });
        await local.pushDocUpdate({ docId, bin: base });
        await firstValueFrom(peer.peerState$.pipe(filter(s => s.synced)));
        const desktop = await device(drive, 'desktop', id);
        expect(read((await desktop.doc.getDocDiff(docId))?.missing)).toEqual({
          root: 'page',
          text: 'offline edit',
        });
      } finally {
        stop.abort();
        await running;
        local.connection.disconnect(true);
        body.destroy();
      }
    }
  );

  it('repairs a missing first update from a complete desktop without editing the note', async () => {
    const drive = new FakeDrive();
    const id = 'repair-base';
    const docId = 'note';
    const body = new YDoc();
    body.getMap('m').set('root', 'page');
    const vector = encodeStateVector(body);
    body.getMap('m').set('text', 'newer');
    const tail = encodeStateAsUpdate(body, vector);
    const desktop = await device(drive, 'desktop', id);
    const remoteClock = await desktop.doc.pushDocUpdate({ docId, bin: tail });
    const phone = await device(drive, 'phone', id);
    const stop = new AbortController();
    const clients = await Promise.all(
      [phone, desktop].map(async ({ doc }, n) => {
        const opts = {
          flavour: 'repair-test-' + n,
          type: 'workspace' as const,
          id,
        };
        const local = new IndexedDBDocStorage(opts);
        const metadata = new IndexedDBDocSyncStorage(opts);
        local.connection.connect();
        await local.connection.waitForConnected();
        if (n === 1) {
          const clock = await local.pushDocUpdate({
            docId,
            bin: encodeStateAsUpdate(body),
          });
          // Older clients saved these checkpoints even when Drive lacked the base.
          await metadata.setPeerPushedClock('drive', clock);
          await metadata.setPeerPulledRemoteClock('drive', remoteClock);
        }
        const peer = new DocSyncPeer('drive', local, metadata, doc);
        return { local, peer, metadata };
      })
    );
    const [reader, writer] = clients;
    const running = [reader.peer.mainLoop(stop.signal)];
    try {
      const state = await firstValueFrom(
        reader.peer.peerState$.pipe(filter(s => s.synced || !!s.errorMessage))
      );
      expect(state.synced).toBe(false);
      expect(state.errorMessage).toContain('original device');
      const done = firstValueFrom(
        writer.peer.peerState$.pipe(filter(s => s.synced))
      );
      running.push(writer.peer.mainLoop(stop.signal));
      await done;
      await phone.poll();
      await vi.waitFor(async () => {
        expect(read((await reader.local.getDoc(docId))?.bin)).toEqual({
          root: 'page',
          text: 'newer',
        });
      });
      expect(
        (
          await firstValueFrom(
            reader.peer.peerState$.pipe(filter(s => s.synced))
          )
        ).errorMessage
      ).toBeNull();
      expect(phone.doc.connection.inner.updates.size).toBe(2);
    } finally {
      stop.abort();
      await Promise.all(running);
      for (const client of clients) client.local.connection.disconnect(true);
    }
  });

  it('counts uncached note and attachment bytes once across a shared sync', async () => {
    const drive = new FakeDrive();
    const desktop = await device(drive, 'desktop');
    const bin = edit(null, 'body', 'text').full;
    await desktop.doc.pushDocUpdate({ docId: 'note', bin });
    await desktop.blob.set({
      key: 'file',
      data: new Uint8Array(200000),
      mime: 'image/png',
      createdAt: new Date(),
    });
    const phone = await device(drive, 'phone');
    const progress = phone.doc.connection.inner.downloads.progress$;
    phone.blob.planDownloads(await phone.blob.list());
    phone.doc.prefetchDocs(['note'], new AbortController().signal);
    expect(progress.value).toEqual({
      downloaded: 0,
      remaining: bin.byteLength + 200000,
    });
    await phone.doc.getDocDiff('note');
    expect(progress.value).toEqual({
      downloaded: bin.byteLength,
      remaining: 200000,
    });
    await phone.blob.get('file');
    phone.doc.prefetchDocs(['note'], new AbortController().signal);
    expect(progress.value).toEqual({
      downloaded: bin.byteLength + 200000,
      remaining: 0,
    });
  });

  it('rolls back a partial file on a failed stream and counts the retry once', async () => {
    const phone = await device(new FakeDrive(), 'phone');
    const { downloads, client } = phone.doc.connection.inner;
    const file = { id: 'large', size: 300000 };
    vi.spyOn(client, 'download')
      .mockImplementationOnce(async (_id, _signal, onChunk) => {
        onChunk?.(120000);
        expect(downloads.progress$.value).toEqual({
          downloaded: 120000,
          remaining: 180000,
        });
        throw new Error('interrupted');
      })
      .mockResolvedValueOnce(new Uint8Array(file.size));
    await expect(downloads.read(client, file)).rejects.toThrow('interrupted');
    expect(downloads.progress$.value).toEqual({
      downloaded: 0,
      remaining: file.size,
    });
    await downloads.read(client, file);
    expect(downloads.progress$.value).toEqual({
      downloaded: file.size,
      remaining: 0,
    });
  });

  it('opens a selected note during first sync while another note is stalled', async () => {
    const drive = new FakeDrive();
    const id = 'fresh-phone';
    const desktop = await device(drive, 'desktop', id);
    for (const docId of [id, 'z-slow', 'a-selected', 'b-other']) {
      await desktop.doc.pushDocUpdate({
        docId,
        bin: edit(null, 'body', docId).full,
      });
    }
    const phone = await device(drive, 'phone', id);
    const client = phone.doc.connection.inner.client;
    const download = client.download.bind(client);
    const stalled = Promise.withResolvers<void>();
    const fetch = vi
      .spyOn(client, 'download')
      .mockImplementation(async file => {
        if (drive.files.get(file)?.appProperties?.doc === 'z-slow') {
          await stalled.promise;
        }
        return download(file);
      });
    const opts = { flavour: 'drive-test', type: 'workspace' as const, id };
    const local = new IndexedDBDocStorage(opts);
    const metadata = new IndexedDBDocSyncStorage(opts);
    local.connection.connect();
    await local.connection.waitForConnected();
    const peer = new DocSyncPeer('drive', local, metadata, phone.doc);
    peer.addPriority(id, 100);
    peer.addPriority('z-slow', 10);
    const stop = new AbortController();
    const synced = vi.fn();
    const sub = peer.peerState$.pipe(filter(s => s.synced)).subscribe(synced);
    const running = peer.mainLoop(stop.signal);
    try {
      await vi.waitFor(async () => {
        expect(read((await local.getDoc(id))?.bin)).toEqual({ body: id });
      });
      peer.addPriority('a-selected', 100);
      await vi.waitFor(async () => {
        expect(read((await local.getDoc('a-selected'))?.bin)).toEqual({
          body: 'a-selected',
        });
        expect(read((await local.getDoc('b-other'))?.bin)).toEqual({
          body: 'b-other',
        });
      });
      expect(synced).not.toHaveBeenCalled();
      expect(
        await metadata.getPeerPulledRemoteClock('drive:verified-v1', 'z-slow')
      ).toBeNull();
      stalled.resolve();
      await vi.waitFor(() => expect(synced).toHaveBeenCalled());
      expect(read((await local.getDoc('z-slow'))?.bin)).toEqual({
        body: 'z-slow',
      });
      expect(fetch).toHaveBeenCalledTimes(4);
    } finally {
      stalled.resolve();
      sub.unsubscribe();
      stop.abort();
      await running;
      local.connection.disconnect(true);
    }
  });
});
