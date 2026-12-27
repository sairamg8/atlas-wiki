/**
 * Atlas: Google OAuth for Drive sync, shared by Electron main and Android.
 * Pure HTTP: each app passes its own `fetch` (Electron net.fetch, Android
 * CapacitorHttp), so no browser CORS rule applies.
 */
/** `drive.file`: only files this app created. Device flow does not allow `drive.appdata`. */
export const GDRIVE_SCOPES = 'https://www.googleapis.com/auth/drive.file email';

export const GOOGLE_DEVICE_CODE_URL =
  'https://oauth2.googleapis.com/device/code';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
export const GOOGLE_USERINFO_URL =
  'https://openidconnect.googleapis.com/v1/userinfo';

export interface GoogleClientConfig {
  clientId: string;
  clientSecret: string;
}

/**
 * Google OAuth device flow (RFC 8628): show a code, the user enters it at
 * google.com/device, the app polls until approved.
 */
export interface DeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresAt: number;
  intervalMs: number;
}

export interface TokenSet {
  accessToken: string;
  expiresAt: number;
  refreshToken?: string;
}

export class GoogleOAuthError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'GoogleOAuthError';
  }
}

export type Fetch = typeof fetch;

/** Answers take a second or two. Without a limit one lost answer hangs sync. */
const ANSWER_LIMIT_MS = 30_000;

function withAnswerLimit<T>(answer: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(
          Object.assign(
            new Error('Google did not answer. Check the internet connection.'),
            { name: 'TimeoutError' }
          )
        ),
      ANSWER_LIMIT_MS
    );
    answer.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

function postForm(
  url: string,
  body: Record<string, string>,
  fetchImpl: Fetch,
  signal?: AbortSignal
) {
  return withAnswerLimit(sendForm(url, body, fetchImpl, signal));
}

async function sendForm(
  url: string,
  body: Record<string, string>,
  fetchImpl: Fetch,
  signal?: AbortSignal
) {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
    signal,
  });
  const text = await res.text();
  let json: Record<string, any> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // keep the raw text for the error below
  }
  return { ok: res.ok, status: res.status, json, text };
}

export async function requestDeviceCode(
  cfg: GoogleClientConfig,
  fetchImpl: Fetch,
  signal?: AbortSignal
): Promise<DeviceCode> {
  const r = await postForm(
    GOOGLE_DEVICE_CODE_URL,
    { client_id: cfg.clientId, scope: GDRIVE_SCOPES },
    fetchImpl,
    signal
  );
  if (!r.ok || !r.json.device_code) {
    throw new GoogleOAuthError(
      r.json.error ?? `http_${r.status}`,
      `Google refused to start sign-in (${r.status}): ${r.json.error_description ?? r.json.error ?? r.text.slice(0, 300)}`
    );
  }
  return {
    deviceCode: r.json.device_code,
    userCode: r.json.user_code,
    verificationUrl: r.json.verification_url ?? r.json.verification_uri,
    expiresAt: Date.now() + Number(r.json.expires_in ?? 1800) * 1000,
    intervalMs: Math.max(1, Number(r.json.interval ?? 5)) * 1000,
  };
}

/**
 * Poll the token endpoint until the user approves, denies, or the code expires.
 * `signal` cancels the wait.
 */
export async function pollDeviceToken(
  cfg: GoogleClientConfig,
  code: DeviceCode,
  signal: AbortSignal,
  fetchImpl: Fetch,
  sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
): Promise<TokenSet> {
  let interval = code.intervalMs;
  while (Date.now() < code.expiresAt) {
    await sleep(interval);
    if (signal.aborted)
      throw new GoogleOAuthError('cancelled', 'Sign-in cancelled.');
    if (Date.now() >= code.expiresAt) break;
    const r = await postForm(
      GOOGLE_TOKEN_URL,
      {
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        device_code: code.deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      },
      fetchImpl,
      signal
    ).catch(error => {
      if (signal.aborted) throw error;
      // No answer, for example on a change from Wi-Fi to mobile data. The code
      // stays valid until it expires or is cancelled: the next poll asks again.
      return null;
    });
    if (!r) continue;
    if (r.ok && r.json.access_token) return toTokenSet(r.json);
    const error = r.json.error as string | undefined;
    if (error === 'authorization_pending') continue;
    if (error === 'slow_down') {
      interval += 5000;
      continue;
    }
    if (error === 'access_denied') {
      throw new GoogleOAuthError(
        error,
        'Access was denied on the Google page.'
      );
    }
    throw new GoogleOAuthError(
      error ?? `http_${r.status}`,
      `Google sign-in failed (${r.status}): ${r.json.error_description ?? error ?? r.text.slice(0, 300)}`
    );
  }
  throw new GoogleOAuthError(
    'expired_token',
    'The sign-in code expired. Try again.'
  );
}

export async function refreshAccessToken(
  cfg: GoogleClientConfig,
  refreshToken: string,
  fetchImpl: Fetch
): Promise<TokenSet> {
  const r = await postForm(
    GOOGLE_TOKEN_URL,
    {
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    },
    fetchImpl
  );
  if (!r.ok || !r.json.access_token) {
    throw new GoogleOAuthError(
      r.json.error ?? `http_${r.status}`,
      `Google token refresh failed (${r.status}): ${r.json.error_description ?? r.json.error ?? r.text.slice(0, 300)}`
    );
  }
  return toTokenSet(r.json);
}

/** Fails without an address: the app keeps the data of each account apart by it. */
export async function fetchEmail(
  accessToken: string,
  fetchImpl: Fetch
): Promise<string> {
  const res = await withAnswerLimit(
    fetchImpl(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  );
  const text = await res.text();
  const email = res.ok ? (JSON.parse(text) as { email?: string }).email : null;
  if (!email) {
    throw new GoogleOAuthError(
      `http_${res.status}`,
      `Google did not say which account this is (${res.status}): ${text.slice(0, 300)}. Try again.`
    );
  }
  return email;
}

export async function revokeToken(token: string, fetchImpl: Fetch) {
  await fetchImpl(GOOGLE_REVOKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }).toString(),
  });
}

function toTokenSet(json: Record<string, any>): TokenSet {
  return {
    accessToken: json.access_token,
    // Refresh a minute early.
    expiresAt: Date.now() + (Number(json.expires_in ?? 3600) - 60) * 1000,
    refreshToken: json.refresh_token,
  };
}
