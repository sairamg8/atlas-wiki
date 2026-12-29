import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  isPackaged: true,
  userData: '',
  getVersion: () => '1.2.0',
  getPath: () => app.userData,
  relaunch: vi.fn(),
  quit: vi.fn(),
}));
vi.mock('electron', () => ({ app }));
vi.mock('../../src/main/net-fetch', () => ({
  netFetch: (url: URL) => fetch(url),
}));
const install = vi.hoisted(() =>
  vi.fn(async (_format: string, _path: string) => {})
);
vi.mock('../../src/main/atlas-update-install', () => ({
  InstallCancelled: class extends Error {},
  dryRunAndInstall: install,
}));

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});
vi.stubGlobal(
  '__ATLAS_UPDATE_KEY__',
  publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
);

const RELEASES = 'https://github.com/o/r/releases/';
const feed = RELEASES + 'latest/download/latest.json';
/** What the release server has, by address. */
let files: Record<string, Buffer>;

function publish(version: string, previous?: string, as = version) {
  const body = Buffer.from('Atlas ' + version);
  const pkg = (name: string) => ({
    name,
    bytes: body.length,
    sha256: createHash('sha256').update(body).digest('hex'),
  });
  const artifacts = {
    rpm: pkg(`Atlas-${version}.rpm`),
    deb: pkg(`Atlas-${version}.deb`),
  };
  const payload = JSON.stringify({
    product: 'com.tessera.atlas.app',
    version,
    previous,
    artifacts,
  });
  const signature = sign('sha256', Buffer.from(payload), privateKey);
  const at = `${RELEASES}download/v${as}/`;
  files[at + 'latest.json'] = Buffer.from(
    JSON.stringify({ payload, signature: signature.toString('base64') })
  );
  for (const { name } of Object.values(artifacts)) files[at + name] = body;
}

async function startApp() {
  vi.resetModules();
  const { atlasUpdateHandlers } = await import('../../src/main/atlas-update');
  return {
    earlier: () => atlasUpdateHandlers.earlier({} as never, feed),
    goBack: (version: string) =>
      atlasUpdateHandlers.goBack({} as never, { feed, version }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  files = {};
  vi.stubGlobal('fetch', async (url: URL) => {
    const body = files[url.href];
    return new Response(body, { status: body ? 200 : 404 });
  });
  app.userData = mkdtempSync(join(tmpdir(), 'atlas-back-'));
  publish('1.0.0');
  publish('1.1.0', '1.0.0');
  publish('1.2.0', '1.1.0');
});

it('installs the complete version before this one', async () => {
  const main = await startApp();
  expect(await main.earlier()).toEqual({ version: '1.1.0', bytes: 11 });
  let content = '';
  install.mockImplementationOnce(async (_format, path) => {
    content = readFileSync(path, 'utf8');
  });
  await main.goBack('1.1.0');
  expect(content).toBe('Atlas 1.1.0');
  expect(app.relaunch).toHaveBeenCalledTimes(1);
  expect(app.quit).toHaveBeenCalledTimes(1);
});

it.each([
  ['no version was checked with this one', () => publish('1.2.0')],
  ['this version was never released', () => (files = {})],
])('offers nothing when %s', async (_why, change) => {
  change();
  expect(await (await startApp()).earlier()).toBeUndefined();
});

it.each([
  ['a newer version', () => publish('1.3.0', undefined, '1.1.0')],
  ['another older version', () => publish('1.0.0', undefined, '1.1.0')],
  ['a release of another version', () => publish('1.1.0', '1.0.0', '1.2.0')],
  [
    'changed bytes',
    () => {
      for (const type of ['rpm', 'deb'])
        files[`${RELEASES}download/v1.1.0/Atlas-1.1.0.${type}`] =
          Buffer.from('Atlas 6.6.6');
    },
  ],
])('installs nothing when the server gives %s', async (_what, change) => {
  change();
  const main = await startApp();
  await expect(main.goBack('1.1.0')).rejects.toThrow();
  expect(install).not.toHaveBeenCalled();
  expect(app.quit).not.toHaveBeenCalled();
});

it('installs only the version the person said yes to', async () => {
  await expect((await startApp()).goBack('1.0.0')).rejects.toThrow(
    'Wrong release version'
  );
  expect(install).not.toHaveBeenCalled();
});
