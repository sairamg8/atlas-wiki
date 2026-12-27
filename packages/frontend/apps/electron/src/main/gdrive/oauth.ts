import {
  type DeviceCode,
  type Fetch,
  fetchEmail as fetchEmailWith,
  type GoogleClientConfig,
  pollDeviceToken as pollDeviceTokenWith,
  refreshAccessToken as refreshAccessTokenWith,
  requestDeviceCode as requestDeviceCodeWith,
  revokeToken as revokeTokenWith,
  type TokenSet,
} from '@affine/nbstore/gdrive-oauth';
import { net } from 'electron';

export type { DeviceCode, TokenSet };

/**
 * Google OAuth device flow, shared code in @affine/nbstore/gdrive-oauth;
 * this file binds it to Electron's network stack.
 */
function describeNetworkError(error: unknown): string {
  const e = error as Error & { cause?: unknown };
  const cause = e?.cause as (Error & { code?: string }) | undefined;
  const detail = cause
    ? ` (${cause.code ?? ''} ${cause.message ?? cause})`
    : '';
  return `${e?.message ?? String(error)}${detail}`.trim();
}

/**
 * Electron's Chromium network stack: uses the system proxy and falls back
 * between IPv6 and IPv4, where Node's fetch failed the first sign-in with a
 * bare "fetch failed". A network-level failure is retried once.
 */
const defaultFetch: Fetch = async (input, init) => {
  const run = () =>
    net.fetch(input as string, init as Parameters<typeof net.fetch>[1]);
  try {
    return await run();
  } catch {
    await new Promise(resolve => setTimeout(resolve, 800));
    try {
      return await run();
    } catch (error) {
      throw new Error(
        `Could not reach Google: ${describeNetworkError(error)}. Check the internet connection and try again.`
      );
    }
  }
};

export const requestDeviceCode = (cfg: GoogleClientConfig) =>
  requestDeviceCodeWith(cfg, defaultFetch);

export const pollDeviceToken = (
  cfg: GoogleClientConfig,
  code: DeviceCode,
  signal: AbortSignal
) => pollDeviceTokenWith(cfg, code, signal, defaultFetch);

export const refreshAccessToken = (
  cfg: GoogleClientConfig,
  refreshToken: string
) => refreshAccessTokenWith(cfg, refreshToken, defaultFetch);

export const fetchEmail = (accessToken: string) =>
  fetchEmailWith(accessToken, defaultFetch);

export const revokeToken = (token: string) =>
  revokeTokenWith(token, defaultFetch);
