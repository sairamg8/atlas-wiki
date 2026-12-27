import 'fake-indexeddb/auto';

import { filter, firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocSyncPeer } from '../../../sync/doc/peer';
import { IndexedDBDocStorage, IndexedDBDocSyncStorage } from '../../idb';
import { bindGDriveApis } from '../api';
import { GDriveDocStorage } from '../doc';
import { FakeDrive } from './fake-drive';
import { closeAll, device, edit, read } from './helpers';

/** Stands in for `window` / worker `self`, which fire 'online'. */
class Network extends EventTarget {
  listeners = 0;
  override addEventListener(
    ...args: Parameters<EventTarget['addEventListener']>
  ) {
    this.listeners++;
    super.addEventListener(...args);
  }
  override removeEventListener(
    ...args: Parameters<EventTarget['removeEventListener']>
  ) {
    this.listeners--;
    super.removeEventListener(...args);
  }
}
let network: Network;

beforeEach(() => {
  network = new Network();
  vi.stubGlobal('addEventListener', network.addEventListener.bind(network));
  vi.stubGlobal(
    'removeEventListener',
    network.removeEventListener.bind(network)
  );
});

afterEach(() => {
  closeAll();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Phone with adaptive polling on fake timers, desktop on real ones. */
async function pair() {
  const drive = new FakeDrive();
  const desktop = await device(drive, 'desktop');
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  const phone = await device(drive, 'phone', 'ws1', undefined, true);
  const connection = phone.doc.connection;
  const refresh = vi.spyOn(connection.inner, 'refresh');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return { drive, desktop, phone, connection, refresh };
}

describe('GDrive poll recovery', () => {
  it('pulls the reply promptly after a successful upload during poll backoff', async () => {
    const { desktop, phone, connection, refresh } = await pair();
    {
      refresh.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      await vi.advanceTimersByTimeAsync(2_000);
      expect(connection.pollError$.value).toBe('Failed to fetch');
      await vi.advanceTimersByTimeAsync(500);
      expect(refresh).toHaveBeenCalledTimes(1);

      await phone.doc.pushDocUpdate({
        docId: 'local',
        bin: edit(null, 'text', 'sent').full,
      });
      await desktop.doc.pushDocUpdate({
        docId: 'reply',
        bin: edit(null, 'text', 'received').full,
      });
      // An upload alone cannot confirm a successful download.
      expect(connection.pollError$.value).toBe('Failed to fetch');
      await vi.advanceTimersByTimeAsync(2_000);
      expect(refresh).toHaveBeenCalledTimes(2);
      expect(connection.pollError$.value).toBeNull();
      expect(read((await phone.doc.getDocDiff('reply'))?.missing)).toEqual({
        text: 'received',
      });
    }
  });

  it('restores the active rate after a manual poll succeeds', async () => {
    const { connection, refresh } = await pair();
    refresh.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    refresh.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await vi.advanceTimersByTimeAsync(2_000 + 4_000);
    expect(refresh).toHaveBeenCalledTimes(2);
    // Next timer poll would be 8 s away; a manual Retry succeeds instead.
    await connection.pollNow();
    expect(refresh).toHaveBeenCalledTimes(3);
    expect(connection.pollError$.value).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(refresh).toHaveBeenCalledTimes(4);
  });

  it('keeps backing off while polls keep failing, capped at 30 s', async () => {
    const { connection, refresh } = await pair();
    refresh.mockRejectedValue(new TypeError('Failed to fetch'));
    // 2 s, then 4, 8, 16, 30 (cap), 30 s between failures.
    await vi.advanceTimersByTimeAsync(2_000 + 4_000 + 8_000 + 16_000);
    expect(refresh).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(refresh).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(refresh).toHaveBeenCalledTimes(6);
    expect(connection.pollError$.value).toBe('Failed to fetch');
  });

  it('does not postpone the next poll on repeated uploads', async () => {
    const { phone, refresh } = await pair();
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(500);
      await phone.doc.pushDocUpdate({
        docId: 'busy',
        bin: edit(null, 'text', String(i)).full,
      });
    }
    // Uploads at 0.5..2 s must not push the 2 s poll back.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('pulls at once when the network comes back after minutes offline', async () => {
    const { desktop, phone, connection, refresh } = await pair();
    refresh.mockRejectedValue(new TypeError('Failed to fetch'));
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    const failed = refresh.mock.calls.length;
    expect(connection.pollError$.value).toBe('Failed to fetch');
    refresh.mockRestore();
    const poll = vi.spyOn(connection, 'pollNow');
    await desktop.doc.pushDocUpdate({
      docId: 'while-away',
      bin: edit(null, 'text', 'arrived').full,
    });
    network.dispatchEvent(new Event('online'));
    expect(poll).toHaveBeenCalledTimes(1);
    await poll.mock.results[0].value;
    expect(failed).toBeGreaterThan(5);
    expect(connection.pollError$.value).toBeNull();
    expect(read((await phone.doc.getDocDiff('while-away'))?.missing)).toEqual({
      text: 'arrived',
    });
    // Back to the active rate, not the 30 s backoff.
    await vi.advanceTimersByTimeAsync(2_000);
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it('reconnects at once when the network returns during a failed connect', async () => {
    const drive = new FakeDrive();
    let offline = true;
    bindGDriveApis(
      {
        getAccessToken: async () => {
          if (offline) throw new Error('offline');
          return 'token';
        },
        getDeviceId: async () => 'phone',
        fetch: drive.fetch,
      },
      'reconnect'
    );
    const doc = new GDriveDocStorage({
      id: 'ws1',
      shareScope: 'reconnect',
      pollIntervalMs: 1e9,
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const errored = new Promise<void>(resolve => {
      const off = doc.connection.onStatusChanged(status => {
        if (status === 'error') {
          off();
          resolve();
        }
      });
    });
    doc.connection.connect();
    try {
      await errored;
      offline = false;
      network.dispatchEvent(new Event('online'));
      // Well before the 3 s reconnect backoff.
      await doc.connection.waitForConnected(AbortSignal.timeout(1_000));
      expect(doc.connection.status).toBe('connected');
    } finally {
      doc.connection.disconnect(true);
    }
  });

  it('stops listening for the network after the last disconnect', async () => {
    const phone = await device(new FakeDrive(), 'phone');
    expect(network.listeners).toBe(1);
    phone.doc.connection.disconnect(true);
    expect(network.listeners).toBe(0);
  });

  it('keeps edits made on both devices while offline and merges them once back online', async () => {
    const drive = new FakeDrive();
    const id = 'offline-both';
    const docId = 'shared';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const stop = new AbortController();
    const clients = await Promise.all(
      ['desktop', 'phone'].map(async name => {
        const remote = await device(drive, name, id, undefined, true);
        const opts = {
          flavour: 'offline-test-' + name,
          type: 'workspace' as const,
          id,
        };
        const local = new IndexedDBDocStorage(opts);
        const metadata = new IndexedDBDocSyncStorage(opts);
        local.connection.connect();
        await local.connection.waitForConnected();
        const peer = new DocSyncPeer('drive', local, metadata, remote.doc);
        return { local, peer, remote };
      })
    );
    const [desktop, phone] = clients;
    const running = clients.map(c => c.peer.mainLoop(stop.signal));
    const localEdit = async (
      c: (typeof clients)[number],
      key: string,
      value: string
    ) => {
      const base = (await c.local.getDoc(docId))?.bin ?? null;
      await c.local.pushDocUpdate({ docId, bin: edit(base, key, value).full });
    };
    const content = async (c: (typeof clients)[number]) =>
      read((await c.local.getDoc(docId))?.bin);
    try {
      await localEdit(desktop, 'root', 'page');
      await vi.waitFor(
        async () => expect(await content(phone)).toEqual({ root: 'page' }),
        { timeout: 15_000, interval: 200 }
      );

      drive.offline = true;
      await localEdit(desktop, 'desktop', 'written offline');
      await localEdit(phone, 'phone', 'written offline');
      // Let both sides fail their uploads and enter the retry loop.
      await firstValueFrom(
        phone.peer.peerState$.pipe(filter(s => !!s.errorMessage))
      );
      await new Promise(r => setTimeout(r, 1_000));
      // Nothing reached Drive, nothing was lost locally.
      expect(await content(desktop)).toEqual({
        root: 'page',
        desktop: 'written offline',
      });

      drive.offline = false;
      network.dispatchEvent(new Event('online'));
      const both = {
        root: 'page',
        desktop: 'written offline',
        phone: 'written offline',
      };
      await vi.waitFor(
        async () => {
          expect(await content(desktop)).toEqual(both);
          expect(await content(phone)).toEqual(both);
        },
        { timeout: 30_000, interval: 250 }
      );
    } finally {
      stop.abort();
      await Promise.allSettled(running);
      for (const c of clients) c.local.connection.disconnect(true);
    }
  }, 60_000);
});
