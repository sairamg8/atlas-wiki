import { expect, test, vi } from 'vitest';

vi.mock('../../src/main/net-fetch', () => ({ netFetch: vi.fn() }));

import { readWeb } from '../../src/main/web-reader';

const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { location } });

test('reads a page behind redirects, without giving it the rights of the app', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(redirect('/there'))
    .mockResolvedValueOnce(
      new Response('<p>Hi</p>', { headers: { 'content-type': 'text/html' } })
    );
  const response = await readWeb('http://example.com/here', fetch);
  expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
    'http://example.com/here',
    'http://example.com/there',
  ]);
  expect(await response.text()).toBe('<p>Hi</p>');
  expect(response.headers.get('content-type')).toBe('text/html');
  expect(response.headers.get('content-security-policy')).toMatch(/^sandbox;/);
});

test.each([
  'http://localhost:8080/',
  'http://192.168.1.1/restart',
  'http://nas/',
  'https://user:word@example.com/',
  'file:///etc/passwd',
])('does not ask %s, also not after a redirect', async target => {
  const fetch = vi.fn().mockResolvedValueOnce(redirect(target));
  expect((await readWeb(target, fetch)).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
  expect((await readWeb('https://example.com/', fetch)).status).toBe(403);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('ends a circle of redirects and a file without an end', async () => {
  const circle = vi.fn(async () => redirect('https://example.com/'));
  expect((await readWeb('https://example.com/', circle)).status).toBe(508);
  const endless = new ReadableStream({
    pull: controller => controller.enqueue(new Uint8Array(1024 * 1024)),
  });
  const response = await readWeb(
    'https://example.com/',
    vi.fn(async () => new Response(endless))
  );
  await expect(response.arrayBuffer()).rejects.toThrow('Too large');
});
