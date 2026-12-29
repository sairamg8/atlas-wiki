import { isLocalNetworkHost } from '@toeverything/infra/utils';

import { netFetch } from './net-fetch';

const MAX_REDIRECTS = 5;
const TIME_LIMIT_MS = 20_000;
const MAX_BYTES = 30 * 1024 * 1024;

/** A doc of someone else must not make this computer ask its own network. */
const isPublic = (url: URL) =>
  /^https?:$/.test(url.protocol) &&
  !url.username &&
  !url.password &&
  !isLocalNetworkHost(url.hostname);

function limited(body: ReadableStream<Uint8Array>) {
  let bytes = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > MAX_BYTES) controller.error(new Error('Too large'));
        else controller.enqueue(chunk);
      },
    })
  );
}

/** Reads a public page or picture for link cards and pasted text. */
export async function readWeb(
  target: string,
  fetchImpl = netFetch
): Promise<Response> {
  let url = new URL(target);
  const signal = AbortSignal.timeout(TIME_LIMIT_MS);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublic(url)) return new Response(null, { status: 403 });
    const response = await fetchImpl(url, { signal });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    return new Response(response.body && limited(response.body), {
      status: response.status,
      headers: {
        'content-type':
          response.headers.get('content-type') ?? 'application/octet-stream',
        // It comes from the address of the app: should anything open it as a
        // page, its scripts must not run as Atlas.
        'content-security-policy': "sandbox; frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
      },
    });
  }
  return new Response(null, { status: 508 });
}
