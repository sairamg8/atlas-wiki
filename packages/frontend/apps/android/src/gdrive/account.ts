import type {
  GDriveAccount,
  GDriveAccountStatus,
} from '@affine/core/modules/gdrive-account';
import {
  fetchEmail,
  pollDeviceToken,
  refreshAccessToken,
  requestDeviceCode,
  revokeToken,
  type TokenSet,
} from '@affine/nbstore/gdrive-oauth';
import { InAppBrowser } from '@capgo/inappbrowser';

import { getGoogleClientConfig } from './config';
import { nativeFetch } from './native-fetch';
import { GDriveToken } from './token-store';

/**
 * Android Google account for Drive sync: the same device flow as the
 * desktop app (show a code, approve it on google.com/device), run in the
 * page with native HTTP; the refresh token is kept by GDriveTokenPlugin.
 */
const listeners = new Set<(status: GDriveAccountStatus) => void>();
let status: GDriveAccountStatus = { state: 'signed-out' };
let access: TokenSet | null = null;
let refreshing: Promise<string> | null = null;
let pending: AbortController | null = null;
let loaded: Promise<void> | null = null;
let authGeneration = 0;

const message = (error: unknown) => String((error as Error)?.message ?? error);

function setStatus(next: GDriveAccountStatus) {
  status = next;
  listeners.forEach(cb => cb(next));
}

function load() {
  loaded ??= (async () => {
    if (!getGoogleClientConfig()) {
      setStatus({
        state: 'unconfigured',
        error:
          'This build has no Google OAuth client. Set ATLAS_GOOGLE_CLIENT_ID and ATLAS_GOOGLE_CLIENT_SECRET before bundling.',
      });
      return;
    }
    try {
      const saved = await GDriveToken.load();
      setStatus(
        saved.token
          ? { state: 'signed-in', email: saved.email, tokenEncrypted: true }
          : { state: 'signed-out' }
      );
    } catch (error) {
      setStatus({ state: 'signed-out', error: message(error) });
    }
  })();
  return loaded;
}

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code);
    return true;
  } catch {
    return false;
  }
}

async function startSignIn(): Promise<GDriveAccountStatus> {
  await load();
  const cfg = getGoogleClientConfig();
  if (!cfg) return status;
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  const gen = ++authGeneration;
  try {
    const code = await requestDeviceCode(cfg, nativeFetch, controller.signal);
    if (controller.signal.aborted || gen !== authGeneration) return status;
    const codeCopied = await copyCode(code.userCode);
    if (controller.signal.aborted || gen !== authGeneration) return status;
    setStatus({
      state: 'pending',
      userCode: code.userCode,
      verificationUrl: code.verificationUrl,
      codeCopied,
    });
    InAppBrowser.open({ url: code.verificationUrl }).catch(console.error);
    pollDeviceToken(cfg, code, controller.signal, nativeFetch)
      .then(async tokens => {
        if (controller.signal.aborted || gen !== authGeneration) return;
        if (!tokens.refreshToken) {
          throw new Error('Google did not return a refresh token. Try again.');
        }
        InAppBrowser.close().catch(() => {});
        const email = await fetchEmail(tokens.accessToken, nativeFetch);
        if (controller.signal.aborted || gen !== authGeneration) return;
        access = tokens;
        await GDriveToken.save({ email, token: tokens.refreshToken });
        if (controller.signal.aborted || gen !== authGeneration) return;
        setStatus({ state: 'signed-in', email, tokenEncrypted: true });
      })
      .catch(error => {
        if (controller.signal.aborted || gen !== authGeneration) return;
        setStatus({ state: 'signed-out', error: message(error) });
      })
      .finally(() => {
        if (pending === controller) pending = null;
      });
  } catch (error) {
    if (controller.signal.aborted || gen !== authGeneration) return status;
    if (pending === controller) pending = null;
    setStatus({ state: 'signed-out', error: message(error) });
  }
  return status;
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && access && access.expiresAt > Date.now()) {
    return access.accessToken;
  }
  refreshing ??= (async () => {
    const gen = authGeneration;
    const cfg = getGoogleClientConfig();
    const saved = await GDriveToken.load();
    if (gen !== authGeneration) {
      throw new Error('Google Drive account changed.');
    }
    if (!cfg || !saved.token) {
      throw new Error('Not signed in to Google Drive.');
    }
    try {
      const next = await refreshAccessToken(cfg, saved.token, nativeFetch);
      if (gen !== authGeneration) {
        throw new Error('Google Drive account changed.');
      }
      access = next;
      if (status.error) setStatus({ ...status, error: undefined });
      return next.accessToken;
    } catch (error) {
      if (gen === authGeneration) {
        const msg = message(error);
        if ((error as { code?: string }).code === 'invalid_grant') {
          access = null;
          await GDriveToken.clear().catch(() => {});
          setStatus({ state: 'signed-out', error: msg });
        } else {
          setStatus({ ...status, error: msg });
        }
      }
      throw error;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function signOut(): Promise<GDriveAccountStatus> {
  authGeneration++;
  pending?.abort();
  pending = null;
  refreshing = null;
  const saved = await GDriveToken.load().catch(() => ({ token: null }));
  access = null;
  await GDriveToken.clear();
  setStatus({ state: 'signed-out' });
  if (saved.token) {
    revokeToken(saved.token, nativeFetch).catch(console.error);
  }
  return status;
}

export const androidGDriveAccount: GDriveAccount = {
  getStatus: async () => {
    await load();
    return status;
  },
  onStatusChanged: cb => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  startSignIn,
  cancelSignIn: async () => {
    authGeneration++;
    pending?.abort();
    pending = null;
    InAppBrowser.close().catch(() => {});
    loaded = null;
    await load();
    return status;
  },
  signOut,
  getAccessToken,
};
