export class DriveRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Worth sending again; decided on Google's full answer, not on `message`. */
    readonly retryable = isRetryableStatus(status, message),
    readonly storageFull = false
  ) {
    super(message);
    this.name = 'DriveRequestError';
  }
}

/** Waits before retry 1, 2, 3 of a request Google asked us to slow down for. */
export const RETRY_DELAYS_MS = [1_000, 3_000, 8_000];

/**
 * Worth retrying: rate limits (429, or 403 with a rate-limit reason) and
 * server errors. Everything else (404, 400, auth) fails at once.
 */
export function isRetryableStatus(status: number, body: string) {
  if (status === 429 || status >= 500) return true;
  return status === 403 && /rateLimitExceeded|userRateLimitExceeded/.test(body);
}

/** A network failure (offline, DNS, reset), not an abort. */
export function isNetworkError(error: unknown, signal?: AbortSignal) {
  return error instanceof TypeError && !signal?.aborted;
}

export function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}

/** Wait before the next attempt: what Google asks for, else the fixed delay. */
export function retryWaitMs(retry: number, res?: Response) {
  const retryAfter = res?.headers?.get?.('Retry-After');
  const retryAfterSec = retryAfter ? Number(retryAfter) : Number.NaN;
  return Number.isFinite(retryAfterSec) && retryAfterSec > 0
    ? Math.min(60_000, retryAfterSec * 1000)
    : RETRY_DELAYS_MS[retry];
}

/** Google's own sentence in an error answer, else the answer as it is. */
function googleMessage(body: string) {
  try {
    const { message } = JSON.parse(body).error;
    if (message && typeof message === 'string') return message;
  } catch {
    // not the usual JSON
  }
  return body.slice(0, 500);
}

/** The error for an answer that is not a success; `body` is its text. */
export function driveRequestError(res: Response, body: string) {
  return new DriveRequestError(
    res.status,
    res.status === 401
      ? 'Google Drive rejected the access token.'
      : `Google Drive request failed (${res.status} ${res.statusText}): ${googleMessage(body)}`,
    isRetryableStatus(res.status, body),
    /storageQuotaExceeded/.test(body)
  );
}

/** Getting an access token: a refresh takes a second, so this only ends a hang. */
const TOKEN_LIMIT_MS = 60_000;

export function withTokenLimit(token: Promise<string>, signal?: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    const abort = () => reject(signal?.reason);
    const timer = setTimeout(
      () => reject(new Error('Google sign-in did not answer. Trying again.')),
      TOKEN_LIMIT_MS
    );
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, { once: true });
    token.then(resolve, reject).finally(() => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    });
  });
}

/** Longest time for a request without a body, and between parts of a download. */
const BASE_LIMIT_MS = 45_000;
/** A slow line that still works: 32 KB/s. */
const MIN_BYTES_PER_MS = 32;

function bodySize(body: RequestInit['body']) {
  if (typeof body === 'string') return body.length;
  if (body instanceof Blob) return body.size;
  return ArrayBuffer.isView(body) ? body.byteLength : 0;
}

/** Limit of one request: the base time plus the time its body needs. */
function requestLimit(body: RequestInit['body']) {
  if (
    typeof AbortSignal === 'undefined' ||
    typeof AbortSignal.timeout !== 'function'
  ) {
    return undefined;
  }
  return AbortSignal.timeout(
    BASE_LIMIT_MS + Math.ceil(bodySize(body) / MIN_BYTES_PER_MS)
  );
}

/** Limit of a download: aborts only when no data arrived for the base time. */
export class StallLimit {
  private controller = new AbortController();
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** Begin a new attempt. */
  start() {
    this.controller = new AbortController();
    this.restart();
    return this.controller.signal;
  }

  /** Data arrived: count from zero again. */
  restart() {
    this.stop();
    this.timer = setTimeout(() => {
      this.controller.abort(
        new DOMException('Google Drive sent no data for 45 s.', 'TimeoutError')
      );
    }, BASE_LIMIT_MS);
  }

  stop() {
    clearTimeout(this.timer);
  }
}

export interface DriveClientOptions {
  getAccessToken: (forceRefresh?: boolean) => Promise<string>;
  fetch?: typeof fetch;
  /** Base URLs, overridable for tests. */
  apiBase?: string;
  uploadBase?: string;
}

/** Authorized fetch with token refresh and retries; DriveClient builds on it. */
export class DriveRequester {
  protected readonly fetchImpl: typeof fetch;
  protected readonly apiBase: string;
  protected readonly uploadBase: string;

  constructor(protected readonly options: DriveClientOptions) {
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.apiBase = options.apiBase ?? 'https://www.googleapis.com/drive/v3';
    this.uploadBase =
      options.uploadBase ?? 'https://www.googleapis.com/upload/drive/v3';
  }

  /**
   * Send a request with the bearer token. Retries once with a fresh token on
   * 401, and up to RETRY_DELAYS_MS.length times on rate limits, server
   * errors and network failures (2 s polling makes Google's 429s likely).
   * `startLimit` replaces the time limit of each attempt.
   */
  protected async request(
    url: string,
    init: RequestInit = {},
    signal?: AbortSignal,
    startLimit?: () => AbortSignal
  ): Promise<Response> {
    let forceRefresh = false;
    let refreshed = false;
    const method = (init.method ?? 'GET').toUpperCase();
    const isIdempotent =
      method === 'GET' ||
      method === 'HEAD' ||
      method === 'PUT' ||
      method === 'DELETE';
    for (let retry = 0; ; retry++) {
      const token = await withTokenLimit(
        this.options.getAccessToken(forceRefresh),
        signal
      );
      let res: Response;
      try {
        res = await this.send(url, init, token, signal, startLimit?.());
      } catch (error) {
        if (
          isIdempotent &&
          isNetworkError(error, signal) &&
          retry < RETRY_DELAYS_MS.length
        ) {
          await sleep(RETRY_DELAYS_MS[retry], signal);
          continue;
        }
        throw error;
      }
      if (res.status === 401 && !refreshed) {
        forceRefresh = refreshed = true;
        retry--;
        continue;
      }
      forceRefresh = false;
      if (res.ok) return res;
      const body = await res.text().catch(() => '');
      const rateLimited =
        res.status === 429 ||
        (res.status === 403 &&
          /rateLimitExceeded|userRateLimitExceeded/i.test(body));
      if (
        (rateLimited ||
          (isIdempotent && isRetryableStatus(res.status, body))) &&
        retry < RETRY_DELAYS_MS.length
      ) {
        await sleep(retryWaitMs(retry, res), signal);
        continue;
      }
      throw driveRequestError(res, body);
    }
  }

  /** One attempt; gives back any answer. The limit also covers its body. */
  protected send(
    url: string,
    init: RequestInit,
    token: string,
    signal?: AbortSignal,
    limit = requestLimit(init.body)
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return this.fetchImpl(url, {
      ...init,
      headers,
      signal:
        signal && limit ? AbortSignal.any([signal, limit]) : (limit ?? signal),
    });
  }
}
