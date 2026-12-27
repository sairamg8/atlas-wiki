import type { Fetch } from '@affine/nbstore/gdrive-oauth';
import { CapacitorHttp } from '@capacitor/core';

/**
 * `fetch` over Android's native HTTP stack (CapacitorHttp). Google's OAuth
 * endpoints send no CORS headers for the WebView origin, so a page fetch
 * would be blocked; the native request is not. Network failures are retried
 * three times with back-off and reported with a readable message.
 */
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'PUT', 'DELETE']);
const isDnsFailure = (error: unknown) =>
  /resolve host|No address associated|UnknownHostException|EAI_AGAIN/i.test(
    String((error as Error)?.message ?? error)
  );

function waitForRetry(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}

export const nativeFetch: Fetch = async (input, init) => {
  const headers: Record<string, string> = {};
  new Headers(init?.headers).forEach((value, key) => {
    headers[key] = value;
  });
  const method = (init?.method ?? 'GET').toUpperCase();
  const signal = init?.signal ?? undefined;
  const options = {
    url: String(input),
    method,
    headers,
    connectTimeout: 10_000,
    readTimeout: 15_000,
    data: typeof init?.body === 'string' ? init.body : undefined,
    responseType: 'text' as const,
  };
  const run = async () => {
    if (signal?.aborted) {
      throw signal.reason ?? new DOMException('Aborted', 'AbortError');
    }
    const res = await CapacitorHttp.request(options);
    signal?.throwIfAborted();
    const body =
      typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? '');
    return new Response(NULL_BODY_STATUSES.has(res.status) ? null : body, {
      status: res.status,
      headers: res.headers,
    });
  };
  // A phone that just switched network (Wi-Fi join, Private DNS
  // handshake) can fail DNS for a few seconds. OAuth uses POST, which is
  // safe to retry only if name resolution failed before a request was sent.
  const delays = [800, 2000, 4000];
  let lastError: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (signal?.aborted) {
        throw signal.reason ?? error;
      }
      lastError = error;
      if (!IDEMPOTENT_METHODS.has(method) && !isDnsFailure(error)) break;
      if (attempt < delays.length) await waitForRetry(delays[attempt], signal);
    }
  }
  const detail = String((lastError as Error)?.message ?? lastError);
  const error = new Error(
    isDnsFailure(lastError)
      ? `Could not look up ${new URL(options.url).host}. Check your network or DNS filter and try again.`
      : `Could not reach Google: ${detail}. Check the internet connection and try again.`
  );
  if (isDnsFailure(lastError)) error.name = 'DNS_LOOKUP_FAILED';
  throw error;
};
