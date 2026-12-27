/**
 * Google OAuth client for Drive sync.
 *
 * The client is a "TVs and Limited Input devices" client (OAuth device flow),
 * the same kind Tessera uses. Google treats installed-app client secrets as
 * non-confidential, but they are still kept out of git: they come from the
 * environment at build time (`ATLAS_GOOGLE_CLIENT_ID`, `ATLAS_GOOGLE_CLIENT_SECRET`,
 * read by `scripts/common.ts`, also from a git-ignored `.env.local` at the
 * repo root) and can be overridden at run time with the same variables.
 */
declare const __ATLAS_GOOGLE_CLIENT_ID__: string;
declare const __ATLAS_GOOGLE_CLIENT_SECRET__: string;

import type { GoogleClientConfig } from '@affine/nbstore/gdrive-oauth';

export type { GoogleClientConfig };

function built(value: () => string) {
  try {
    return value();
  } catch {
    // Not defined (tests, or a build without the defines).
    return '';
  }
}

export function getGoogleClientConfig(): GoogleClientConfig | null {
  const clientId =
    process.env.ATLAS_GOOGLE_CLIENT_ID ||
    built(() => __ATLAS_GOOGLE_CLIENT_ID__);
  const clientSecret =
    process.env.ATLAS_GOOGLE_CLIENT_SECRET ||
    built(() => __ATLAS_GOOGLE_CLIENT_SECRET__);
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}
