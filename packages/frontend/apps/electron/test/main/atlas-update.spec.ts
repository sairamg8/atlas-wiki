import { generateKeyPairSync, sign } from 'node:crypto';

import { expect, it, vi } from 'vitest';

import {
  fetchFollowingAllowedRedirects,
  readRelease,
} from '../../src/main/atlas-update';

vi.mock('electron', () => ({ app: {}, dialog: {}, shell: {} }));
const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
});
const key = publicKey
  .export({ type: 'spki', format: 'der' })
  .toString('base64');
function release(name = 'Atlas.rpm') {
  const payload = JSON.stringify({
    product: 'com.tessera.atlas.app',
    version: '1.0.10',
    artifacts: { rpm: { name, sha256: 'c'.repeat(64), bytes: 128 } },
  });
  return JSON.stringify({
    payload,
    signature: sign('sha256', Buffer.from(payload), privateKey).toString(
      'base64'
    ),
  });
}
it('accepts signed newer releases only', () => {
  expect(readRelease(release(), key, '1.0.9', 'rpm')?.version).toBe('1.0.10');
  expect(readRelease(release(), key, '1.0.10', 'rpm')).toBeUndefined();
  expect(readRelease(release(), key, '2.0.0', 'rpm')).toBeUndefined();
});
it('refuses changed manifests, wrong packages and paths outside the download directory', () => {
  expect(() =>
    readRelease(release().replace('1.0.10', '1.0.11'), key, '1.0.9', 'rpm')
  ).toThrow('signature');
  expect(() => readRelease(release(), key, '1.0.9', 'deb')).toThrow('package');
  expect(() =>
    readRelease(release('../other.rpm'), key, '1.0.9', 'rpm')
  ).toThrow('package');
});

function redirect(location: string) {
  return new Response(null, { status: 302, headers: { location } });
}
it('follows GitHub release redirects to the asset CDN', async () => {
  const seen: string[] = [];
  const fetchImpl = (async (url: URL) => {
    seen.push(url.href);
    if (url.hostname === 'github.com' && url.pathname.includes('/latest/'))
      return redirect('/o/r/releases/download/v1.0.2/latest.json');
    if (url.hostname === 'github.com')
      return redirect('https://release-assets.githubusercontent.com/x?sig=1');
    return new Response('ok', { status: 200 });
  }) as unknown as typeof fetch;
  const response = await fetchFollowingAllowedRedirects(
    new URL('https://github.com/o/r/releases/latest/download/latest.json'),
    fetchImpl
  );
  expect(await response.text()).toBe('ok');
  expect(seen).toEqual([
    'https://github.com/o/r/releases/latest/download/latest.json',
    'https://github.com/o/r/releases/download/v1.0.2/latest.json',
    'https://release-assets.githubusercontent.com/x?sig=1',
  ]);
});
it('refuses redirects to other hosts, to http, and redirect loops', async () => {
  const to = (location: string) =>
    (async () => redirect(location)) as unknown as typeof fetch;
  const feed = new URL(
    'https://github.com/o/r/releases/latest/download/latest.json'
  );
  await expect(
    fetchFollowingAllowedRedirects(feed, to('https://evil.example/latest.json'))
  ).rejects.toThrow('untrusted host');
  await expect(
    fetchFollowingAllowedRedirects(feed, to('http://github.com/latest.json'))
  ).rejects.toThrow('HTTPS');
  await expect(
    fetchFollowingAllowedRedirects(feed, to('https://github.com/again'))
  ).rejects.toThrow('Too many');
  await expect(
    fetchFollowingAllowedRedirects(new URL('http://example.com/latest.json'))
  ).rejects.toThrow('HTTPS');
});
