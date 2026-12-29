import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  userData: '',
  /** Open password prompts; call one with its exit code. */
  prompts: [] as ((code: number) => void)[],
  promptLimit: -1,
}));
vi.mock('electron', () => ({
  app: {
    getPath: () => h.userData,
    getVersion: () => '1.0.2',
    isPackaged: true,
  },
}));
vi.mock('../../src/main/net-fetch', () => ({
  netFetch: (url: URL, init?: RequestInit) => fetch(url, init),
}));
// No real rpm, apt-get or pkexec ever runs here.
vi.mock('node:child_process', () => ({
  execFile: (
    file: string,
    _args: string[],
    options: { timeout: number },
    done: (error: object | null, stdout: string, stderr: string) => void
  ) => {
    const end = (code: number) => done(code ? { code } : null, '', '');
    if (file === 'pkexec') {
      h.promptLimit = options.timeout;
      h.prompts.push(end);
    } else end(0);
  },
}));

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});
vi.stubGlobal(
  '__ATLAS_UPDATE_KEY__',
  publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
);
const PARTS = 10;
const body = Buffer.alloc(1000, 7);
const file = (name: string) => ({
  name,
  bytes: body.length,
  sha256: createHash('sha256').update(body).digest('hex'),
});
const payload = JSON.stringify({
  product: 'com.tessera.atlas.app',
  version: '1.0.3',
  artifacts: { rpm: file('A.rpm'), deb: file('A.deb') },
});
const feed = JSON.stringify({
  payload,
  signature: sign('sha256', Buffer.from(payload), privateKey).toString(
    'base64'
  ),
});

/** Virtual time the server let pass. */
let elapsed = 0;

/**
 * Serves the package in ten parts, one every `gapMs`; after `parts` of them it
 * goes silent. The clock moves only while the app waits for data.
 */
function serve(gapMs: number, parts = PARTS) {
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    if (url.pathname.endsWith('.json')) return new Response(feed);
    const signal = init.signal!;
    let sent = 0;
    return new Response(
      new ReadableStream(
        {
          async pull(controller) {
            if (sent === PARTS) return controller.close();
            do {
              await vi.advanceTimersByTimeAsync(gapMs);
              elapsed += gapMs;
            } while (sent === parts && !signal.aborted);
            if (signal.aborted) return controller.error(signal.reason);
            controller.enqueue(body.subarray(sent * 100, ++sent * 100));
          },
        },
        { highWaterMark: 0 }
      )
    );
  });
}

beforeEach(() => {
  elapsed = 0;
  h.userData = mkdtempSync(join(tmpdir(), 'atlas-update-'));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(h.userData, { recursive: true, force: true });
});

async function check() {
  const { atlasUpdateHandlers } = await import('../../src/main/atlas-update');
  return atlasUpdateHandlers.check(undefined as never, {
    feed: 'https://github.com/o/r/latest.json',
    download: true,
  });
}

it('lets a slow download that keeps moving run past 5 minutes', async () => {
  serve(50_000);
  expect(await check()).toEqual({
    update: { version: '1.0.3', bytes: 1000, ready: true, declined: false },
  });
  expect(elapsed).toBe(500_000);
});

it('stops a download that gets no data for a minute and says so', async () => {
  serve(10_000, 3);
  await expect(check()).rejects.toThrow('no data for 60 s');
  expect(elapsed).toBe(90_000);
  expect(readdirSync(join(h.userData, 'updates'))).toEqual([]);
});

it.each([
  ['closes', 'The download was cut off'],
  ['breaks', 'The download was cut off (net::ERR_FAILED)'],
  ['has a newer release', 'The release changed during the download'],
])('says so in words when the server %s halfway', async (how, message) => {
  vi.stubGlobal('fetch', async (url: URL) => {
    if (url.pathname.endsWith('.json')) return new Response(feed);
    if (how === 'has a newer release')
      return new Response(null, { status: 404 });
    return new Response(
      new ReadableStream({
        pull(controller) {
          if (how === 'breaks') controller.error(new Error('net::ERR_FAILED'));
          else {
            controller.enqueue(body.subarray(0, 300));
            controller.close();
          }
        },
      })
    );
  });
  await expect(check()).rejects.toThrow(new Error(message));
  expect(readdirSync(join(h.userData, 'updates'))).toEqual([]);
});

it('shows one password prompt for all tabs and remembers a refusal', async () => {
  serve(0);
  expect((await check()).update).toMatchObject({ declined: false });
  const { atlasUpdateHandlers } = await import('../../src/main/atlas-update');
  const tabs = [atlasUpdateHandlers.install(), atlasUpdateHandlers.install()];
  const results = Promise.allSettled(tabs);
  while (!h.prompts.length) await new Promise(r => setImmediate(r));
  expect(h.prompts).toHaveLength(1);
  // It waits for a user who is away from the computer.
  expect(h.promptLimit).toBe(0);
  h.prompts[0](126);
  expect((await results).map(result => result.status)).toEqual([
    'rejected',
    'rejected',
  ]);
  expect((await check()).update).toMatchObject({ ready: true, declined: true });
});
