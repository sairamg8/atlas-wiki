import 'fake-indexeddb/auto';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { DocSyncPeer } from '../../../sync/doc/peer';
import { IndexedDBDocStorage, IndexedDBDocSyncStorage } from '../../idb';
import { DriveClient } from '../drive-client';
import {
  deleteDriveWorkspace,
  listDriveWorkspaceStates,
  setDriveWorkspaceName,
} from '../workspaces';
import { FakeDrive } from './fake-drive';
import { closeAll, device, edit, read } from './helpers';

afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
});

/** `drive`, but `refuse` answers some requests with a 403 from Google. */
function refusing(drive: FakeDrive, refuse: (url: string) => boolean) {
  const fetch: typeof globalThis.fetch = async (input, init) =>
    refuse(String(input))
      ? Response.json(
          { error: { errors: [{ reason: 'storageQuotaExceeded' }] } },
          { status: 403 }
        )
      : drive.fetch(input, init);
  return { fetch } as FakeDrive;
}

describe('one failure does not stop the rest of the Drive sync', () => {
  it('downloads other notes while an upload is refused, then uploads it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const drive = new FakeDrive();
    const id = 'full-drive';
    const other = await device(drive, 'other', id);
    const notes = Array.from({ length: 10 }, (_, i) => `note-${i}`);
    for (const docId of notes) {
      await other.doc.pushDocUpdate({ docId, bin: edit(null, 'k', 'v').full });
    }
    let full = true;
    let refused = 0;
    const phone = await device(
      refusing(drive, url => {
        if (!full || !url.includes('/upload/')) return false;
        refused++;
        return true;
      }),
      'phone',
      id
    );
    const opts = { flavour: 'full-drive', type: 'workspace' as const, id };
    const local = new IndexedDBDocStorage(opts);
    const metadata = new IndexedDBDocSyncStorage(opts);
    local.connection.connect();
    await local.connection.waitForConnected();
    // Sorts before the other notes, so it is tried first.
    await local.pushDocUpdate({
      docId: 'edited',
      bin: edit(null, 'k', 'offline').full,
    });
    const peer = new DocSyncPeer('drive', local, metadata, phone.doc);
    const messages = new Set<string | null>();
    peer.peerState$.subscribe(state => messages.add(state.errorMessage));
    const stop = new AbortController();
    const running = peer.mainLoop(stop.signal);
    try {
      await vi.waitFor(async () => {
        expect(refused).toBeGreaterThan(0);
        expect(Object.keys(await local.getDocTimestamps())).toEqual(
          expect.arrayContaining(notes)
        );
      });
      // The real reason is shown, and nothing counts as sent.
      expect([...messages].join()).toContain('storageQuotaExceeded');
      expect(await metadata.getPeerPushedClock('drive', 'edited')).toBeNull();
      expect(refused).toBe(1);

      full = false;
      await vi.waitFor(
        async () => {
          await other.poll();
          expect(read((await other.doc.getDocDiff('edited'))?.missing)).toEqual(
            { k: 'offline' }
          );
        },
        { timeout: 10_000, interval: 250 }
      );
    } finally {
      stop.abort();
      await running.catch(() => {});
      local.connection.disconnect(true);
    }
  }, 20_000);

  it.each([
    ['refused by Drive', 403],
    ['listed, but its file is gone', 404],
    ['too slow', 0],
  ])(
    'downloads other notes while one cannot be read: %s',
    async (_, status) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const info = vi.spyOn(console, 'info').mockImplementation(() => {});
      const drive = new FakeDrive();
      const id = `bad-note-${status}`;
      const other = await device(drive, 'other', id);
      // Sorts before the other notes, so it is tried first.
      const notes = [
        'bad',
        ...Array.from({ length: 10 }, (_, i) => `note-${i}`),
      ];
      for (const docId of notes) {
        await other.doc.pushDocUpdate({
          docId,
          bin: edit(null, 'k', 'v').full,
        });
      }
      const file = [...drive.files.values()].find(
        f => f.appProperties?.doc === 'bad'
      )!;
      let tries = 0;
      let broken = true;
      const phone = await device(
        {
          fetch: async (input, init) => {
            if (
              !broken ||
              !String(input).includes(`/files/${file.id}?alt=media`)
            )
              return drive.fetch(input, init);
            tries++;
            if (!status) throw new DOMException('too slow', 'TimeoutError');
            return new Response('cannotDownloadFile', { status });
          },
        } as FakeDrive,
        'phone',
        id
      );
      const opts = { flavour: 'bad-note', type: 'workspace' as const, id };
      const local = new IndexedDBDocStorage(opts);
      const metadata = new IndexedDBDocSyncStorage(opts);
      local.connection.connect();
      await local.connection.waitForConnected();
      const peer = new DocSyncPeer('drive', local, metadata, phone.doc);
      let last: { errorMessage: string | null; synced: boolean } | undefined;
      peer.peerState$.subscribe(state => (last = state));
      const stop = new AbortController();
      const running = peer.mainLoop(stop.signal);
      const loaded = async () => Object.keys(await local.getDocTimestamps());
      try {
        await vi.waitFor(
          async () => {
            expect(await loaded()).toHaveLength(10);
            expect(last?.errorMessage).toBeTruthy();
          },
          { timeout: 20_000, interval: 100 }
        );
        expect(await loaded()).not.toContain('bad');
        expect(last?.synced).toBe(false);
        // A new note arrives while the bad one waits.
        const bin = edit(null, 'k', 'v').full;
        await other.doc.pushDocUpdate({ docId: 'new', bin });
        await phone.poll();
        await vi.waitFor(async () => expect(await loaded()).toContain('new'));
        expect(tries).toBeGreaterThan(0);

        broken = false;
        await vi.waitFor(
          async () => {
            const record = await local.getDoc('bad');
            expect(read(record?.bin)).toEqual({ k: 'v' });
            expect(last).toMatchObject({ errorMessage: null, synced: true });
          },
          { timeout: 15_000, interval: 250 }
        );
        const starts = info.mock.calls.filter(
          ([m]) => m === 'Remote sync started'
        );
        expect(starts).toHaveLength(1);
      } finally {
        stop.abort();
        await running.catch(() => {});
        local.connection.disconnect(true);
      }
    },
    40_000
  );

  it('finds new attachments while a note cannot be downloaded', async () => {
    const drive = new FakeDrive();
    const desktop = await device(drive, 'desktop');
    let bad = '';
    const phone = await device(
      refusing(drive, url => !!bad && url.includes(`/files/${bad}?alt=media`)),
      'phone'
    );
    await desktop.doc.pushDocUpdate({
      docId: 'bad',
      bin: edit(null, 'k', 'v').full,
    });
    bad = [...drive.files.values()].find(
      file => file.appProperties?.doc === 'bad'
    )!.id;
    const data = new Uint8Array([1, 2, 3]);
    await desktop.blob.set({ key: 'image', data, mime: 'image/png' });

    // The note's error is still reported, and it is tried again.
    await expect(phone.poll()).rejects.toThrow('403');
    expect((await phone.blob.get('image'))?.data).toEqual(data);
    bad = '';
    await phone.poll();
    expect(phone.doc.connection.pollError$.value).toBeNull();
  });
});

describe('deleting a workspace', () => {
  it('can be finished later when it failed halfway', async () => {
    const drive = new FakeDrive();
    const { doc } = await device(drive, 'pc', 'old');
    for (const docId of ['a', 'b', 'c']) {
      await doc.pushDocUpdate({ docId, bin: edit(null, 'text', docId).full });
    }
    const client = new DriveClient({
      getAccessToken: async () => 'token',
      fetch: drive.fetch,
    });
    await setDriveWorkspaceName(client, 'old', 'Old');
    const real = client.delete.bind(client);
    vi.spyOn(client, 'delete')
      .mockImplementationOnce(real)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(deleteDriveWorkspace(client, 'old')).rejects.toThrow();
    // Other devices already treat it as deleted; the files are still there.
    expect((await listDriveWorkspaceStates(client)).deletedIds).toEqual([
      'old',
    ]);
    await deleteDriveWorkspace(client, 'old');
    expect(
      [...drive.files.values()].filter(f => f.name.endsWith('.yupdate'))
    ).toEqual([]);
  });
});
