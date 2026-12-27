import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindGDriveApis } from '../api';
import { GDriveConnection } from '../connection';
import { FakeDrive } from './fake-drive';
import { transferTime } from './helpers';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/**
 * Opening the Drive folder failed (offline at start, or the network died
 * during a reconnect). Some outages end without an OS `online` event, so the
 * reconnect backoff itself must come back within seconds, not a minute.
 */
describe('Google Drive reconnect backoff', () => {
  it('waits 3, 6, 12, 24 s, then retries every 30 s, never giving up', () => {
    const conn = new GDriveConnection({ id: 'ws', shareScope: 'backoff' });
    const delay = (n: number) =>
      (
        conn as unknown as { getRetryDelay(retryCount: number): number }
      ).getRetryDelay(n);
    expect([0, 1, 2, 3, 4, 5, 50].map(delay)).toEqual([
      3_000, 6_000, 12_000, 24_000, 30_000, 30_000, 30_000,
    ]);
  });
});

/** A connection whose Drive answers each listing after `ms(page)`. */
function slowListing(shareScope: string, ms: (page: number) => number) {
  const drive = new FakeDrive();
  let pages = 0;
  bindGDriveApis(
    {
      getAccessToken: async () => 'token',
      getDeviceId: async () => 'phone',
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const updates = [...drive.files.values()].find(
          file => file.name === 'updates'
        );
        const q = url.searchParams.get('q') ?? '';
        if (!updates || !q.startsWith(`'${updates.id}'`)) {
          return drive.fetch(input, init);
        }
        const page = Number(url.searchParams.get('pageToken') ?? 1);
        pages++;
        await transferTime(ms(page), init?.signal);
        return page < 12
          ? Response.json({ files: [], nextPageToken: String(page + 1) })
          : drive.fetch(input, init);
      },
    },
    shareScope
  );
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const connection = new GDriveConnection({ id: 'big', shareScope });
  return { connection, pages: () => pages };
}

describe('Google Drive connecting time limit', () => {
  it('connects when the listing takes many pages', async () => {
    const { connection, pages } = slowListing('many-pages', () => 5_000);
    connection.connect();
    await vi.advanceTimersByTimeAsync(61_000);
    expect(connection.status).toBe('connected');
    expect(pages()).toBe(12);
    // The limit ends with the attempt.
    await vi.advanceTimersByTimeAsync(20_000);
    expect(connection.status).toBe('connected');
    connection.disconnect(true);
  });

  it('gives up 15 s after a page that never comes', async () => {
    const { connection } = slowListing('dead-page', page =>
      page < 3 ? 5_000 : 1e9
    );
    connection.connect();
    await vi.advanceTimersByTimeAsync(24_000);
    expect(connection.status).toBe('connecting');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(connection.status).toBe('error');
    expect(connection.error?.message).toBe('connecting timeout');
    connection.disconnect(true);
  });
});
