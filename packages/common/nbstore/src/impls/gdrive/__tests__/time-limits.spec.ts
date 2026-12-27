import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DriveClient } from '../drive-client';
import { FakeDrive } from './fake-drive';
import { numberedBytes, slowUplink, useFakeTimeLimits } from './helpers';

const MB = 1024 * 1024;

beforeEach(() => useFakeTimeLimits());

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const client = (fetch: typeof globalThis.fetch) =>
  new DriveClient({ getAccessToken: async () => 't', fetch });

/** An answer that sends `parts`, one every `gapMs`, and then stays open. */
function streaming(parts: Uint8Array[], gapMs: number, ends: boolean) {
  return (async (_input, init) => {
    const signal = init?.signal;
    let next = 0;
    return new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          const stop = () => controller.error(signal?.reason);
          signal?.addEventListener('abort', stop);
          const send = () => {
            if (signal?.aborted) return;
            if (next < parts.length) {
              controller.enqueue(parts[next++]);
              setTimeout(send, gapMs);
            } else if (ends) {
              signal?.removeEventListener('abort', stop);
              controller.close();
            }
          };
          setTimeout(send, gapMs);
        },
      })
    );
  }) as typeof fetch;
}

describe('Drive time limits', () => {
  it.each([undefined, () => {}])(
    'lets a steady download run longer than 45 s (progress: %s)',
    async onChunk => {
      const data = numberedBytes(1000);
      const parts = Array.from({ length: 10 }, (_, i) =>
        data.subarray(i * 100, (i + 1) * 100)
      );
      const start = Date.now();
      const download = client(streaming(parts, 30_000, true)).download(
        'f1',
        undefined,
        onChunk
      );
      const done = expect(download).resolves.toEqual(data);
      await vi.advanceTimersByTimeAsync(400_000);
      await done;
      expect(Date.now() - start).toBe(400_000);
    }
  );

  it('ends a download that gets no data for 45 s', async () => {
    const fetch = streaming([numberedBytes(100)], 30_000, false);
    let ended = false;
    const download = client(fetch).download('f1');
    download.catch(() => {}).finally(() => (ended = true));
    const failed = expect(download).rejects.toMatchObject({
      name: 'TimeoutError',
    });
    await vi.advanceTimersByTimeAsync(74_000);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    await failed;
  });

  it('ends a listing whose answer stops halfway', async () => {
    const fetch = streaming([new TextEncoder().encode('{"fi')], 1_000, false);
    const failed = expect(client(fetch).list('q')).rejects.toMatchObject({
      name: 'TimeoutError',
    });
    await vi.advanceTimersByTimeAsync(46_000);
    await failed;
  });

  it('gives an upload in one request the time its bytes need', async () => {
    const drive = new FakeDrive();
    const c = client(slowUplink(drive, 40_000));
    const data = numberedBytes(5 * MB);
    const upload = c.upload({ name: 'five', parentId: 'root' }, data);
    upload.catch(() => {});
    await vi.advanceTimersByTimeAsync(140_000);
    const { id } = await upload;
    expect(Buffer.compare(drive.files.get(id)!.data, data)).toBe(0);

    const more = numberedBytes(8 * MB);
    const update = c.updateContent(id, more, { doc: 'd' });
    update.catch(() => {});
    await vi.advanceTimersByTimeAsync(220_000);
    await update;
    expect(Buffer.compare(drive.files.get(id)!.data, more)).toBe(0);
  });

  it('still ends an upload that hangs', async () => {
    const c = client(slowUplink(new FakeDrive(), 10));
    const upload = c.upload(
      { name: 'five', parentId: 'root' },
      numberedBytes(5 * MB)
    );
    const failed = expect(upload).rejects.toMatchObject({
      name: 'TimeoutError',
    });
    await vi.advanceTimersByTimeAsync(45_000 + (5 * MB) / 32 + 1_000);
    await failed;
  });

  it('reports an access token that never arrives', async () => {
    const result = new DriveClient({
      getAccessToken: () => new Promise(() => {}),
      fetch: new FakeDrive().fetch,
    })
      .list('trashed = false')
      .catch(error => String(error.message));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(
      await Promise.race([result, Promise.resolve('still waiting')])
    ).toMatch(/sign-in did not answer/);
  });
});
