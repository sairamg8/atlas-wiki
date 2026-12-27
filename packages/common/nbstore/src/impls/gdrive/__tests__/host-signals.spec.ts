import 'fake-indexeddb/auto';

import { BehaviorSubject, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindGDriveApis, type GDriveApis } from '../api';
import { GDriveDocStorage } from '../doc';
import { FakeDrive } from './fake-drive';
import { edit, read } from './helpers';

const opened: GDriveDocStorage[] = [];
let seq = 0;

afterEach(() => {
  for (const d of opened.splice(0)) d.connection.disconnect(true);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A device whose host reports network changes itself (like Android). */
async function hostDevice(
  drive: FakeDrive,
  name: string,
  hidden$ = new BehaviorSubject(false),
  more: Partial<GDriveApis> = {}
) {
  const online$ = new Subject<void>();
  const shareScope = `host-${++seq}-${name}`;
  bindGDriveApis(
    {
      getAccessToken: async () => 'token',
      getDeviceId: async () => name,
      fetch: drive.fetch,
      hidden$,
      online$,
      ...more,
    },
    shareScope
  );
  const doc = new GDriveDocStorage({ id: 'ws1', shareScope });
  doc.connection.connect();
  await doc.connection.waitForConnected();
  opened.push(doc);
  return { doc, online$, hidden$ };
}

async function plainDevice(drive: FakeDrive, name: string) {
  const shareScope = `plain-${++seq}-${name}`;
  bindGDriveApis(
    {
      getAccessToken: async () => 'token',
      getDeviceId: async () => name,
      fetch: drive.fetch,
    },
    shareScope
  );
  const doc = new GDriveDocStorage({
    id: 'ws1',
    shareScope,
    pollIntervalMs: 1e9,
  });
  doc.connection.connect();
  await doc.connection.waitForConnected();
  opened.push(doc);
  return doc;
}

it('polls a hidden app as seldom as its host asks, and at once when opened', async () => {
  const drive = new FakeDrive();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  const { doc, hidden$ } = await hostDevice(drive, 'phone', undefined, {
    hiddenPollMs: 600_000,
  });
  hidden$.next(true);
  const poll = vi.spyOn(doc.connection, 'pollNow');
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(poll.mock.calls.length).toBeGreaterThan(3);
  expect(poll.mock.calls.length).toBeLessThan(8);
  poll.mockClear();
  hidden$.next(false);
  expect(poll).toHaveBeenCalledTimes(1);
});

describe('GDrive host network signal', () => {
  it('pulls at once when the host reports the network is back', async () => {
    const drive = new FakeDrive();
    const desktop = await plainDevice(drive, 'desktop');
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const phone = await hostDevice(drive, 'phone');
    const connection = phone.doc.connection;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const refresh = vi.spyOn(connection.inner, 'refresh');
    refresh.mockRejectedValue(new TypeError('Failed to fetch'));
    await vi.advanceTimersByTimeAsync(60_000);
    refresh.mockRestore();
    await desktop.pushDocUpdate({
      docId: 'note',
      bin: edit(null, 'text', 'from desktop').full,
    });
    const poll = vi.spyOn(connection, 'pollNow');
    phone.online$.next();
    expect(poll).toHaveBeenCalledTimes(1);
    await poll.mock.results[0].value;
    expect(connection.pollError$.value).toBeNull();
    expect(read((await phone.doc.getDocDiff('note'))?.missing)).toEqual({
      text: 'from desktop',
    });
  });

  it('drops a poll stuck on the old network and polls again', async () => {
    const drive = new FakeDrive();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const phone = await hostDevice(drive, 'phone');
    const connection = phone.doc.connection;
    const space = connection.inner;
    const real = space.refresh.bind(space);
    let stuckSignal: AbortSignal | undefined;
    const refresh = vi
      .spyOn(space, 'refresh')
      .mockImplementationOnce((_full, signal) => {
        stuckSignal = signal;
        // A request on a dead socket: never answers until aborted.
        return new Promise((_, reject) =>
          signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError'))
          )
        );
      })
      .mockImplementation(real);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    phone.online$.next();
    expect(stuckSignal?.aborted).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(2);
    await refresh.mock.results[1].value;
    // The timer keeps running after the dropped poll.
    await vi.advanceTimersByTimeAsync(2_000);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it('stops listening to the host after the last disconnect', async () => {
    const phone = await hostDevice(new FakeDrive(), 'phone');
    expect(phone.online$.observed).toBe(true);
    phone.doc.connection.disconnect(true);
    expect(phone.online$.observed).toBe(false);
    expect(phone.hidden$.observed).toBe(false);
  });

  it('keeps the 30 s poll in the background while edits upload', async () => {
    const drive = new FakeDrive();
    const desktop = await plainDevice(drive, 'desktop');
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const phone = await hostDevice(drive, 'phone', new BehaviorSubject(true));
    const { inner: space } = phone.doc.connection;
    const refresh = vi.spyOn(space, 'refresh');
    await desktop.pushDocUpdate({
      docId: 'note',
      bin: edit(null, 'text', 'from desktop').full,
    });
    for (let second = 10; second <= 60; second += 10) {
      await vi.advanceTimersByTimeAsync(10_000);
      await phone.doc.pushDocUpdate({
        docId: 'local',
        bin: edit(null, 'text', String(second)).full,
      });
    }
    expect(refresh.mock.calls.length).toBe(2);
    expect([...space.updates.forDoc('note')]).toHaveLength(1);
  });

  it('polls at the active rate while the host is visible, slow when hidden', async () => {
    const drive = new FakeDrive();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const hidden$ = new BehaviorSubject(true);
    const phone = await hostDevice(drive, 'phone', hidden$);
    const refresh = vi.spyOn(phone.doc.connection.inner, 'refresh');
    await vi.advanceTimersByTimeAsync(29_000);
    expect(refresh).toHaveBeenCalledTimes(0);
    hidden$.next(false);
    // Coming into view polls at once, then every 2 s.
    expect(refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
