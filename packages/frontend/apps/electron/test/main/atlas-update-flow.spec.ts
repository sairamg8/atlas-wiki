import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  isPackaged: true,
  userData: '',
  getVersion: () => '1.0.0',
  getPath: () => app.userData,
  relaunch: vi.fn(),
  quit: vi.fn(),
  exit: vi.fn(),
}));
vi.mock('electron', () => ({ app }));
vi.mock('../../src/main/net-fetch', () => ({
  netFetch: (url: URL, init?: RequestInit) => fetch(url, init),
}));
const install = vi.hoisted(() => vi.fn(async (_format: string) => {}));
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
const FEED = 'https://github.com/o/r/releases/latest/download/latest.json';
const PACKAGE = Buffer.from('x'.repeat(6));
function manifest() {
  const pkg = (name: string) => ({
    name,
    bytes: PACKAGE.length,
    sha256: createHash('sha256').update(PACKAGE).digest('hex'),
  });
  const payload = JSON.stringify({
    product: 'com.tessera.atlas.app',
    version: '1.0.1',
    artifacts: { rpm: pkg('Atlas.rpm'), deb: pkg('Atlas.deb') },
  });
  const signature = sign('sha256', Buffer.from(payload), privateKey);
  return JSON.stringify({ payload, signature: signature.toString('base64') });
}

vi.stubGlobal('fetch', async (url: URL) =>
  url.pathname.endsWith('latest.json')
    ? new Response(manifest())
    : new Response(PACKAGE)
);

/** The app starts: every test gets its own main process state. */
async function startApp() {
  vi.resetModules();
  const { atlasUpdateHandlers } = await import('../../src/main/atlas-update');
  return {
    check: () =>
      atlasUpdateHandlers.check({} as never, { feed: FEED, download: true }),
    install: () => atlasUpdateHandlers.install(),
  };
}
const files = () => readdirSync(join(app.userData, 'updates')).length;

beforeEach(() => {
  app.userData = mkdtempSync(join(tmpdir(), 'atlas-update-'));
});
afterEach(() => {
  vi.clearAllMocks();
});

it('removes downloads that ended with the app', async () => {
  mkdirSync(join(app.userData, 'updates'));
  for (const name of ['Atlas.rpm.1.part', 'Old.rpm'])
    writeFileSync(join(app.userData, 'updates', name), 'x');
  await (await startApp()).check();
  expect(files()).toBe(1);
});

it('asks for the password once, also with several tabs', async () => {
  const main = await startApp();
  await main.check();
  let finish = () => {};
  install.mockReturnValueOnce(new Promise(resolve => (finish = resolve)));
  const tabs = [main.install(), main.install()];
  await vi.waitFor(() => expect(install).toHaveBeenCalled());
  finish();
  await Promise.all(tabs);
  expect(install).toHaveBeenCalledTimes(1);
  // A normal quit, so that settings from the last second are saved.
  expect(app.relaunch).toHaveBeenCalledTimes(1);
  expect(app.quit).toHaveBeenCalledTimes(1);
  expect(app.exit).not.toHaveBeenCalled();
});
