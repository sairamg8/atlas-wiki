import { Readable } from 'node:stream';

import { net } from 'electron';

const contentType = (value?: string | string[]) =>
  value ? { 'content-type': [value].flat()[0] } : undefined;

/**
 * `fetch` through Chromium, which uses the system's proxy and falls back from
 * IPv6 to IPv4. Redirects are returned, not followed. `net.fetch` cannot do
 * that: it fails with "Redirect was cancelled" and does not say the target.
 */
export const netFetch = (url: URL, { signal }: RequestInit = {}) =>
  new Promise<Response>((resolve, reject) => {
    const request = net.request({
      url: url.href,
      redirect: 'manual',
      cache: 'no-store',
    });
    let body: Readable | undefined;
    signal?.addEventListener('abort', () => {
      reject(signal.reason);
      body?.destroy(signal.reason);
      request.abort();
    });
    request.on('redirect', (status, _method, location) => {
      resolve(new Response(null, { status, headers: { location } }));
      request.abort();
    });
    request.on('response', message => {
      // Electron does not declare that its messages are Node streams.
      body = message as unknown as Readable;
      try {
        resolve(
          new Response(Readable.toWeb(body) as ReadableStream, {
            status: message.statusCode,
            headers: contentType(message.headers['content-type']),
          })
        );
      } catch (error) {
        // A status that has no body, such as 204.
        reject(error);
      }
    });
    request.on('error', error =>
      reject(new Error(`No connection (${error.message})`))
    );
    request.end();
  });
