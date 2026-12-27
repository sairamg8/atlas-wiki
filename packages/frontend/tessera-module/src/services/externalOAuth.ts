import type { LocalOAuthStatus, OAuthTokenResult } from './native/types.ts';

/**
 * Atlas: when Todos runs inside Atlas Wiki (the AFFiNE-based app), the
 * Google account is the app's own (Settings > Storage > Google Drive). The
 * host sets this provider, and googleOAuth.ts asks it first instead of
 * Tessera's Tauri/Capacitor/local-server OAuth. Same Google client, same
 * drive.file grant, so Todos reads and writes the same Drive files as the
 * standalone Tessera app.
 */
export interface ExternalOAuthProvider {
  onChange?(listener: () => void): () => void;
  status(): Promise<LocalOAuthStatus>;
  token(forceRefresh: boolean): Promise<OAuthTokenResult>;
  /** Shown when Todos asks to sign in: sign-in lives in the host app. */
  signInHint: string;
}

let provider: ExternalOAuthProvider | null = null;

export function setExternalOAuthProvider(
  next: ExternalOAuthProvider | null
): void {
  provider = next;
}

export function getExternalOAuthProvider(): ExternalOAuthProvider | null {
  return provider;
}
