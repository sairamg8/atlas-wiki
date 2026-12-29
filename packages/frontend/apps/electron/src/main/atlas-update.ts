import { createHash, createPublicKey, verify } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { app } from 'electron';

import { dryRunAndInstall, InstallCancelled } from './atlas-update-install';
import { netFetch } from './net-fetch';
import type { NamespaceHandlers } from './type';

declare const __ATLAS_UPDATE_KEY__: string;

type Package = { name: string; sha256: string; bytes: number };
type Ready = Package & { path: string; version: string };
let ready: Ready | undefined;
/** Every tab runs its own updater; these hold for the whole app run. */
let installing: Promise<void> | undefined;
let declined = '';

function versionCode(version: string) {
  if (!/^(0|[1-9]\d?)\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.test(version))
    throw new Error('Invalid release version');
  return version.split('.').reduce((total, n) => total * 1000 + Number(n), 0);
}

export function readRelease(
  raw: string,
  key: string,
  installed: string,
  format: 'rpm' | 'deb'
) {
  const { payload, signature } = JSON.parse(raw);
  const pub = createPublicKey({
    format: 'der',
    type: 'spki',
    key: Buffer.from(key, 'base64'),
  });
  if (
    typeof payload !== 'string' ||
    !verify(
      'sha256',
      Buffer.from(payload),
      pub,
      Buffer.from(signature, 'base64')
    )
  ) {
    throw new Error('Release signature verification failed');
  }
  const { product, version, artifacts } = JSON.parse(payload);
  if (product !== 'com.tessera.atlas.app') throw new Error('Wrong application');
  if (versionCode(version) <= versionCode(installed)) return;
  const pkg: Package | undefined =
    artifacts && typeof artifacts === 'object' ? artifacts[format] : undefined;
  if (
    !pkg ||
    !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(pkg.name) ||
    !pkg.name.endsWith('.' + format) ||
    !/^[a-f0-9]{64}$/.test(pkg.sha256) ||
    !Number.isSafeInteger(pkg.bytes) ||
    pkg.bytes <= 0 ||
    pkg.bytes > 1024 ** 3
  )
    throw new Error('Missing or invalid Linux package');
  return { pkg, version: version as string };
}

async function matches(file: string, pkg: Package) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex') === pkg.sha256;
}

// GitHub Releases answers every download with a redirect: the feed's own host
// first, then its asset CDN. Only these hops are followed, each over HTTPS. The
// signature and SHA-256 checks protect the bytes; this list limits where they
// may come from.
export const REDIRECT_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);
const MAX_REDIRECTS = 5;

function checkHttps(url: URL) {
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Use an HTTPS update feed');
}

export async function fetchFollowingAllowedRedirects(
  url: URL,
  fetchImpl: typeof netFetch = netFetch,
  signal?: AbortSignal
) {
  let current = url;
  for (let hop = 0; ; hop++) {
    checkHttps(current);
    const response = await fetchImpl(current, { redirect: 'manual', signal });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get('location');
    await response.body?.cancel().catch(() => undefined);
    if (!location)
      throw new Error('Release server sent a redirect without a target');
    if (hop >= MAX_REDIRECTS) throw new Error('Too many update redirects');
    const next = new URL(location, current);
    if (!REDIRECT_HOSTS.has(next.hostname))
      throw new Error('Update redirect to an untrusted host: ' + next.hostname);
    current = next;
  }
}

const NO_RELEASE = 'No release is published yet';
/** Longest wait for the next piece of data; a slow download may take hours. */
const STALL_LIMIT_MS = 60_000;

async function fetchFile(
  url: URL,
  limit: number,
  write: (bytes: Uint8Array) => Promise<void>
) {
  const stalled = new AbortController();
  const timer = setTimeout(() => {
    stalled.abort(new Error('The release server sent no data for 60 s'));
  }, STALL_LIMIT_MS);
  try {
    return await readFile(url, limit, write, stalled.signal, () =>
      timer.refresh()
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readFile(
  url: URL,
  limit: number,
  write: (bytes: Uint8Array) => Promise<void>,
  signal: AbortSignal,
  onData: () => void
) {
  const response = await fetchFollowingAllowedRedirects(url, netFetch, signal);
  if (!response.ok || !response.body)
    throw new Error(
      response.status === 404
        ? NO_RELEASE
        : 'Release server returned ' + response.status
    );
  let count = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read().catch(error => {
        if (signal.aborted) throw error;
        throw new Error(`The download was cut off (${error.message})`);
      });
      if (done) break;
      onData();
      count += value.byteLength;
      if (count > limit) throw new Error('Download exceeds expected size');
      await write(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return count;
}

/** Old installers, and downloads that ended with the app. */
async function removeOthers(dir: string, keep: string) {
  for (const entry of await readdir(dir).catch(() => []))
    if (entry !== keep) await rm(join(dir, entry), { force: true });
}

let activeCheck: ReturnType<typeof runCheck> | null = null;

async function check(feed: string, download: boolean) {
  if (activeCheck) return activeCheck;
  activeCheck = runCheck(feed, download).finally(() => {
    activeCheck = null;
  });
  return activeCheck;
}

async function runCheck(feed: string, download: boolean) {
  const url = new URL(feed);
  const parts: Uint8Array[] = [];
  await fetchFile(url, 65536, async bytes => {
    parts.push(bytes);
  });
  const release = readRelease(
    Buffer.concat(parts).toString(),
    __ATLAS_UPDATE_KEY__,
    app.getVersion(),
    existsSync('/etc/debian_version') ? 'deb' : 'rpm'
  );
  if (!release) return {};
  const { pkg, version } = release;
  const dir = join(app.getPath('userData'), 'updates');
  const path = join(dir, pkg.name);
  let cached = existsSync(path) && (await matches(path, pkg));
  if (download && !cached) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await removeOthers(dir, pkg.name);
    const part = path + '.' + crypto.randomUUID() + '.part';
    try {
      const file = await open(part, 'wx', 0o600);
      try {
        const bytes = await fetchFile(
          new URL(pkg.name, url),
          pkg.bytes,
          chunk => file.writeFile(chunk)
        ).catch(error => {
          // The feed was there: a newer release took its place meanwhile.
          throw error.message === NO_RELEASE
            ? new Error('The release changed during the download')
            : error;
        });
        if (bytes !== pkg.bytes) throw new Error('The download was cut off');
      } finally {
        await file.close();
      }
      if (!(await matches(part, pkg)))
        throw new Error('Update checksum failed');
      await rename(part, path);
      cached = true;
    } finally {
      await rm(part, { force: true });
    }
  }
  if (cached) ready = { ...pkg, version, path };
  return {
    update: {
      version,
      bytes: pkg.bytes,
      ready: cached,
      declined: declined === version,
    },
  };
}

// No in-app button or dialog: verify again, dry-run the package, install it
// behind the system password prompt, then restart into the new version.
async function installReady() {
  const file = ready;
  if (!file || !(await matches(file.path, file)))
    throw new Error('Download and verify the update again');
  if (!app.isPackaged)
    throw new Error('Development build: updates install only in packaged apps');
  const format = file.path.endsWith('.deb') ? 'deb' : 'rpm';
  try {
    await dryRunAndInstall(format, file.path);
  } catch (error) {
    if (error instanceof InstallCancelled) declined = file.version;
    throw error;
  }
  app.relaunch();
  // Not exit(): that skips saving the settings and the other quit steps.
  app.quit();
}

export const atlasUpdateHandlers = {
  check: async (_event, options: { feed: string; download: boolean }) =>
    check(options.feed, options.download),
  /** One password prompt at a time, also when several tabs ask. */
  install: () => {
    installing ??= installReady().finally(() => {
      installing = undefined;
    });
    return installing;
  },
} satisfies NamespaceHandlers;
