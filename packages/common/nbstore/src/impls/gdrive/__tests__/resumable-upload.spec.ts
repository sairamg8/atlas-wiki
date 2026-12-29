import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OverCapacityError } from '../../../storage';
import { DriveClient } from '../drive-client';
import { unfinishedUploads } from '../unfinished-uploads';
import { FakeDrive } from './fake-drive';
import {
  closeAll,
  device,
  numberedBytes,
  slowUplink,
  useFakeTimeLimits,
} from './helpers';

// upload-restart.spec.ts tests the real one.
vi.mock('../unfinished-uploads', () => ({ unfinishedUploads: new Map() }));

const MB = 1024 * 1024;
const CHUNK = 4 * MB;
const TOTAL = 10 * MB + 123;
const meta = { name: 'hash', parentId: 'root' };
const data = numberedBytes(TOTAL);

let drive: FakeDrive;
let getAccessToken: ReturnType<
  typeof vi.fn<(force?: boolean) => Promise<string>>
>;

beforeEach(() => {
  (unfinishedUploads as unknown as Map<string, string>).clear();
  useFakeTimeLimits();
  drive = new FakeDrive();
  getAccessToken = vi.fn(async () => 't');
});

afterEach(() => {
  closeAll();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const client = (fetch = drive.fetch) =>
  new DriveClient({ getAccessToken, fetch });

/** Let every wait pass, then give the outcome. */
async function settle<T>(work: Promise<T>) {
  const outcome = work.then(
    value => ({ value, error: undefined }),
    error => ({ value: undefined, error })
  );
  await vi.runAllTimersAsync();
  return outcome;
}

/** Exactly one copy on Drive, equal to what was sent. */
function expectStored(expected = data, name = meta.name) {
  const files = [...drive.files.values()].filter(f => f.name === name);
  expect(files).toHaveLength(1);
  expect(Buffer.compare(files[0].data, expected)).toBe(0);
}

const range = (start: number, end: number) =>
  `bytes ${start}-${end - 1}/${TOTAL}`;
const question = `bytes */${TOTAL}`;
const ranges = () => drive.uploads.puts.map(put => put.range);

describe('resumable upload', () => {
  it('finishes a large file on a slow line', async () => {
    const start = Date.now();
    const upload = client(slowUplink(drive, 100_000)).upload(meta, data);
    expect((await settle(upload)).error).toBeUndefined();
    // Far longer than one request may take without a body.
    expect(Date.now() - start).toBeGreaterThan(100_000);
    expect(ranges()).toEqual([
      range(0, CHUNK),
      range(CHUNK, 2 * CHUNK),
      range(2 * CHUNK, TOTAL),
    ]);
    expectStored();
  });

  it('goes on where Drive says when it stored only a part', async () => {
    drive.uploads.nextChunks = [MB, 0];
    expect((await settle(client().upload(meta, data))).error).toBeUndefined();
    expect(ranges()).toEqual([
      range(0, CHUNK),
      range(MB, MB + CHUNK),
      question,
      range(MB, MB + CHUNK),
      range(MB + CHUNK, MB + 2 * CHUNK),
      range(MB + 2 * CHUNK, TOTAL),
    ]);
    expectStored();
  });

  it('asks after a lost chunk and sends no stored byte again', async () => {
    drive.uploads.nextChunks = ['ok', 'lost', 'answer-lost'];
    expect((await settle(client().upload(meta, data))).error).toBeUndefined();
    expect(ranges()).toEqual([
      range(0, CHUNK),
      question,
      range(CHUNK, 2 * CHUNK),
      question,
      range(2 * CHUNK, TOTAL),
    ]);
    expectStored();
  });

  it('asks after a server error or a rate limit', async () => {
    let answers = [503, 429, 403];
    const upload = client(async (input, init) => {
      const isChunk = init?.method === 'PUT' && String(input).includes('/s1');
      if (isChunk && drive.uploads.puts.length === 1 && answers.length) {
        drive.failNext = [answers.shift()!];
      }
      return drive.fetch(input, init);
    }).upload(meta, data);
    expect((await settle(upload)).error).toBeUndefined();
    expect(answers).toEqual([]);
    expect(ranges().slice(0, 3)).toEqual([
      range(0, CHUNK),
      question,
      range(CHUNK, 2 * CHUNK),
    ]);
    expectStored();
  });

  it('leaves one file when the answer to the last chunk is lost', async () => {
    drive.uploads.nextChunks = ['ok', 'ok', 'answer-lost'];
    const { value } = await settle(client().upload(meta, data));
    expect(ranges().at(-1)).toBe(question);
    expect(drive.files.get(value!.id)?.name).toBe(meta.name);
    expectStored();
  });

  it('resumes the same session after an outage longer than all retries', async () => {
    const c = client();
    drive.uploads.nextChunks = ['ok', 'lost', 'lost', 'lost', 'lost'];
    const failed = await settle(c.upload(meta, data));
    expect(failed.error).toBeInstanceOf(TypeError);
    expect(drive.files.size).toBe(0);
    const before = drive.uploads.puts.length;
    expect((await settle(c.upload(meta, data))).error).toBeUndefined();
    expect(drive.uploads.opened).toBe(1);
    expect(ranges().slice(before)).toEqual([
      question,
      range(CHUNK, 2 * CHUNK),
      range(2 * CHUNK, TOTAL),
    ]);
    expectStored();
  });

  it('counts only failures without progress', async () => {
    drive.uploads.nextChunks = [
      ...(['lost', 'lost', 'lost', 'ok'] as const),
      ...(['lost', 'lost', 'lost', 'ok'] as const),
    ];
    expect((await settle(client().upload(meta, data))).error).toBeUndefined();
    expectStored();
  });

  it('gives up when Drive never stores anything', async () => {
    drive.uploads.nextChunks = Array.from({ length: 50 }, () => 0);
    const { error } = await settle(client().upload(meta, data));
    expect(error).toMatchObject({ name: 'DriveRequestError' });
    expect(drive.uploads.nextChunks).toHaveLength(46);
  });

  it('opens one new session when the old one is gone', async () => {
    const upload = client(async (input, init) => {
      if (ranges().length === 2 && drive.uploads.opened === 1) {
        drive.uploads.expireAll();
      }
      return drive.fetch(input, init);
    }).upload(meta, data);
    expect((await settle(upload)).error).toBeUndefined();
    expect(drive.uploads.opened).toBe(2);
    expectStored();
  });

  it('opens a new session when a remembered one is gone', async () => {
    const c = client();
    drive.uploads.nextChunks = ['ok', 'lost', 'lost', 'lost', 'lost'];
    await settle(c.upload(meta, data));
    drive.uploads.expireAll();
    expect((await settle(c.upload(meta, data))).error).toBeUndefined();
    expect(drive.uploads.opened).toBe(2);
    expectStored();
  });

  it('never reports a gone session as a missing file', async () => {
    const upload = client(async (input, init) => {
      if (init?.method === 'PUT') drive.uploads.expireAll();
      return drive.fetch(input, init);
    }).upload(meta, data);
    // A 404 would make the caller check for a deleted workspace.
    expect((await settle(upload)).error).toMatchObject({ status: 410 });
    expect(drive.uploads.opened).toBe(2);
  });

  it('refreshes the token once in the middle', async () => {
    const c = client(async (input, init) => {
      if (ranges().length === 1 && getAccessToken.mock.calls.length === 3) {
        drive.rejectNext401 = 1;
      }
      return drive.fetch(input, init);
    });
    expect((await settle(c.upload(meta, data))).error).toBeUndefined();
    expect(getAccessToken.mock.calls.filter(([force]) => force)).toHaveLength(
      1
    );
    expect(ranges().slice(0, 3)).toEqual([
      range(0, CHUNK),
      question,
      range(CHUNK, 2 * CHUNK),
    ]);
    expectStored();
  });

  it('fails when Drive also rejects the fresh token', async () => {
    const upload = client(async (input, init) => {
      if (ranges().length === 1) drive.rejectNext401 = 1;
      return drive.fetch(input, init);
    }).upload(meta, data);
    expect((await settle(upload)).error).toMatchObject({ status: 401 });
    expect(getAccessToken.mock.calls.filter(([force]) => force)).toHaveLength(
      1
    );
  });

  it('stops at once when aborted, during a chunk and during a wait', async () => {
    const reason = new Error('stopped');
    const duringChunk = new AbortController();
    const slow = client(slowUplink(drive, 100_000)).upload(
      meta,
      data,
      duringChunk.signal
    );
    const failed = expect(slow).rejects.toBe(reason);
    await vi.advanceTimersByTimeAsync(60_000);
    duringChunk.abort(reason);
    await failed;
    const duringWait = new AbortController();
    drive.uploads.nextChunks = ['lost'];
    const next = { ...meta, name: 'next' };
    const waiting = client().upload(next, data, duringWait.signal);
    const stopped = expect(waiting).rejects.toBe(reason);
    await vi.advanceTimersByTimeAsync(500);
    duringWait.abort(reason);
    await stopped;
    const { requests } = drive;
    await vi.runAllTimersAsync();
    expect(drive.requests).toBe(requests);
    expect(ranges()).toEqual([range(0, CHUNK)]);
    expect(drive.files.size).toBe(0);
  });

  it('never resumes with the bytes of another doc file', async () => {
    const c = client();
    // Snapshots of all docs share one name.
    const doc = (id: string) => ({ ...meta, appProperties: { doc: id } });
    drive.uploads.nextChunks = ['ok', 'lost', 'lost', 'lost', 'lost'];
    await settle(c.upload(doc('a'), data));
    const other = data.slice().reverse();
    expect((await settle(c.upload(doc('b'), other))).error).toBeUndefined();
    expectStored(other);
  });

  it('keeps two uploads of the same file apart', async () => {
    const c = client();
    const both = Promise.all([c.upload(meta, data), c.upload(meta, data)]);
    expect((await settle(both)).error).toBeUndefined();
    for (const file of drive.files.values()) {
      expect(Buffer.compare(file.data, data)).toBe(0);
    }
  });

  it('reports a full Drive as over capacity', async () => {
    const full = new Response(
      '{"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}',
      { status: 403 }
    );
    let puts = 0;
    const { blob } = await device(
      {
        fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
          init?.method === 'PUT' && ++puts === 2
            ? full
            : drive.fetch(input, init),
      } as FakeDrive,
      'a'
    );
    const set = blob.set({ key: 'hash', data, mime: 'video/mp4' });
    // Not settle(): the connection polls for as long as time passes.
    await expect(set).rejects.toBeInstanceOf(OverCapacityError);
    expect(puts).toBe(2);
  });
});
