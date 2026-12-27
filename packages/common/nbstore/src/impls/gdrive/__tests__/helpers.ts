import type { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { applyUpdate, Doc as YDoc, encodeStateAsUpdate } from 'yjs';

import { bindGDriveApis } from '../api';
import { GDriveBlobStorage } from '../blob';
import { GDriveDocStorage } from '../doc';
import type { FakeDrive } from './fake-drive';

let scopeSeq = 0;
const opened: GDriveDocStorage[] = [];

/** One "device": its own device id and connection, sharing the fake Drive. */
export async function device(
  drive: FakeDrive,
  deviceId: string,
  ws = 'ws1',
  hidden$?: BehaviorSubject<boolean>,
  adaptivePolling = false
) {
  const shareScope = `t${++scopeSeq}-${deviceId}`;
  bindGDriveApis(
    {
      getAccessToken: async () => 'token',
      getDeviceId: async () => deviceId,
      hidden$,
      fetch: drive.fetch,
    },
    shareScope
  );
  const doc = new GDriveDocStorage({
    id: ws,
    shareScope,
    pollIntervalMs: adaptivePolling ? undefined : 1e9,
  });
  const blob = new GDriveBlobStorage({ id: ws, shareScope });
  doc.connection.connect();
  await doc.connection.waitForConnected();
  opened.push(doc);
  return { doc, blob, poll: () => doc.connection.pollNow() };
}

export function edit(base: Uint8Array | null, key: string, value: string) {
  const ydoc = new YDoc();
  if (base) applyUpdate(ydoc, base);
  ydoc.getMap('m').set(key, value);
  return { full: encodeStateAsUpdate(ydoc) };
}

export function read(bin: Uint8Array | undefined) {
  const ydoc = new YDoc();
  if (bin) applyUpdate(ydoc, bin);
  return ydoc.getMap('m').toJSON();
}

/** Disconnects every device opened by `device` (call in afterEach). */
export function closeAll() {
  for (const d of opened.splice(0)) d.connection.disconnect(true);
}

/** `size` bytes that differ everywhere, so a misplaced part is noticed. */
export function numberedBytes(size: number) {
  const words = new Uint32Array(Math.ceil(size / 4)).map((_, i) => i + 1);
  return new Uint8Array(words.buffer, 0, size);
}

/** Fake timers that also drive AbortSignal.timeout, which vitest leaves real. */
export function useFakeTimeLimits() {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
    const controller = new AbortController();
    setTimeout(
      () => controller.abort(new DOMException('timed out', 'TimeoutError')),
      ms
    );
    return controller.signal;
  });
}

/** Resolves after `ms`; rejects at once when the request is aborted. */
export function transferTime(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}

/** The fake Drive behind an uplink of `bytesPerSecond`. */
export function slowUplink(
  drive: FakeDrive,
  bytesPerSecond: number
): typeof fetch {
  return async (input, init) => {
    const body = init?.body as Uint8Array | Blob | string | undefined;
    const bytes =
      body instanceof Blob
        ? body.size
        : typeof body === 'string'
          ? body.length
          : (body?.byteLength ?? 0);
    await transferTime((bytes / bytesPerSecond) * 1000, init?.signal);
    return drive.fetch(input, init);
  };
}
