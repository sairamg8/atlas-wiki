import { afterEach, describe, expect, it, vi } from 'vitest';

import { DriveClient } from '../drive-client';
import { driveRequestError } from '../drive-request';
import { FakeDrive } from './fake-drive';

afterEach(() => {
  vi.useRealTimers();
});

describe('DriveClient resilience', () => {
  const client = (drive: FakeDrive) =>
    new DriveClient({ getAccessToken: async () => 't', fetch: drive.fetch });

  it('retries rate limits and server errors, then succeeds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const drive = new FakeDrive();
    drive.failNext = [429, 503];
    const listing = client(drive).list("'root' in parents");
    await vi.runAllTimersAsync();
    await expect(listing).resolves.toEqual([]);
    expect(drive.requests).toBe(3);
  });

  it('does not retry a 404', async () => {
    const drive = new FakeDrive();
    await expect(client(drive).download('missing')).resolves.toBeNull();
    expect(drive.requests).toBe(1);
  });

  it("shows Google's sentence instead of its JSON and knows a full Drive", () => {
    const message = "The user's Drive storage quota has been exceeded.";
    const body = {
      error: { message, errors: [{ reason: 'storageQuotaExceeded', message }] },
    };
    const res = new Response(null, { status: 403, statusText: 'Forbidden' });
    const error = driveRequestError(res, JSON.stringify(body));
    expect(error.message).toBe(
      `Google Drive request failed (403 Forbidden): ${message}`
    );
    expect(error.storageFull).toBe(true);
    expect(driveRequestError(res, '<html>').message).toContain('<html>');
  });

  it('uploads files over 5 MB with a resumable session', async () => {
    const drive = new FakeDrive();
    const big = new Uint8Array(6 * 1024 * 1024).fill(7);
    const file = await client(drive).upload(
      { name: 'big.bin', parentId: 'root' },
      big
    );
    expect(drive.files.get(file.id)?.data.byteLength).toBe(big.byteLength);
    const back = await client(drive).download(file.id);
    expect(back?.byteLength).toBe(big.byteLength);
    expect(back?.[0]).toBe(7);
    expect(back?.[big.byteLength - 1]).toBe(7);
  });
});
