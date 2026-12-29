import { clipboard, shell } from 'electron';
import { BehaviorSubject } from 'rxjs';

import {
  lastChangesSent,
  sendLastChanges$,
  setSendsLastChanges,
} from '../last-changes';
import { logger } from '../logger';
import { showTesseraNotification } from '../tessera-focus/notify';
import type { MainEventRegister, NamespaceHandlers } from '../type';
import { getGoogleClientConfig } from './config';
import {
  fetchEmail,
  pollDeviceToken,
  refreshAccessToken,
  requestDeviceCode,
  revokeToken,
  type TokenSet,
} from './oauth';
import {
  clearAccount,
  getDeviceId,
  keyringAvailable,
  loadAccount,
  saveAccount,
} from './store';
import { appHidden$, watchAppVisibility } from './visibility';

/** What the renderer shows in Settings > Google Drive. */
export interface GDriveAccountStatus {
  state: 'unconfigured' | 'signed-out' | 'pending' | 'signed-in';
  email?: string | null;
  /** Device flow: the code to type at `verificationUrl`. */
  userCode?: string;
  verificationUrl?: string;
  /** The user code was put on the clipboard for pasting on Google's page. */
  codeCopied?: boolean;
  /** false = token saved without an OS keyring (plain text on disk). */
  tokenEncrypted?: boolean;
  /** Full text of the last error, shown as-is (never hidden). */
  error?: string;
}

const status$ = new BehaviorSubject<GDriveAccountStatus>({
  state: 'signed-out',
});
let access: TokenSet | null = null;
let refreshing: Promise<string> | null = null;
let pending: AbortController | null = null;
let authGeneration = 0;

function setStatus(next: GDriveAccountStatus) {
  status$.next(next);
}

/** Sync ended without a press on "Sign out". Nobody would see it if only the settings page said so. */
function signedOutBy(error: unknown) {
  const text = String((error as Error)?.message ?? error);
  setStatus({ state: 'signed-out', error: text });
  showTesseraNotification('Google Drive sync is off', text);
}

/** Read the saved account once at startup. */
export async function initGDriveAccount() {
  if (!getGoogleClientConfig()) {
    setStatus({
      state: 'unconfigured',
      error:
        'This build has no Google OAuth client. Set ATLAS_GOOGLE_CLIENT_ID and ATLAS_GOOGLE_CLIENT_SECRET.',
    });
    return;
  }
  try {
    const account = await loadAccount();
    setStatus(
      account
        ? {
            state: 'signed-in',
            email: account.email,
            tokenEncrypted: account.encrypted,
          }
        : { state: 'signed-out' }
    );
  } catch (error) {
    signedOutBy(error);
  }
}

async function startSignIn(): Promise<GDriveAccountStatus> {
  const cfg = getGoogleClientConfig();
  if (!cfg) return status$.value;
  pending?.abort();
  const controller = new AbortController();
  pending = controller;
  const gen = ++authGeneration;
  try {
    const code = await requestDeviceCode(cfg);
    // Cancelled (or started again) meanwhile: do not open the browser.
    if (controller.signal.aborted || gen !== authGeneration) {
      return status$.value;
    }
    let codeCopied = false;
    try {
      clipboard.writeText(code.userCode);
      codeCopied = true;
    } catch (error) {
      logger.warn('gdrive: cannot copy the code to the clipboard', error);
    }
    setStatus({
      state: 'pending',
      userCode: code.userCode,
      verificationUrl: code.verificationUrl,
      codeCopied,
    });
    shell.openExternal(code.verificationUrl).catch(error => {
      logger.error('gdrive: cannot open the browser', error);
    });
    pollDeviceToken(cfg, code, controller.signal)
      .then(async tokens => {
        if (controller.signal.aborted || gen !== authGeneration) return;
        if (!tokens.refreshToken) {
          throw new Error('Google did not return a refresh token. Try again.');
        }
        const email = await fetchEmail(tokens.accessToken);
        if (controller.signal.aborted || gen !== authGeneration) return;
        access = tokens;
        const encrypted = await saveAccount(email, tokens.refreshToken);
        if (controller.signal.aborted || gen !== authGeneration) return;
        setStatus({ state: 'signed-in', email, tokenEncrypted: encrypted });
      })
      .catch(error => {
        if (controller.signal.aborted || gen !== authGeneration) return;
        logger.error('gdrive: sign-in failed', error);
        setStatus({
          state: 'signed-out',
          error: String(error?.message ?? error),
        });
      })
      .finally(() => {
        if (pending === controller) pending = null;
      });
  } catch (error) {
    if (controller.signal.aborted || gen !== authGeneration) {
      return status$.value;
    }
    if (pending === controller) pending = null;
    logger.error('gdrive: sign-in could not start', error);
    setStatus({
      state: 'signed-out',
      error: String((error as Error)?.message ?? error),
    });
  }
  return status$.value;
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && access && access.expiresAt > Date.now()) {
    return access.accessToken;
  }
  refreshing ??= (async () => {
    const gen = authGeneration;
    const cfg = getGoogleClientConfig();
    const account = await loadAccount();
    if (gen !== authGeneration) {
      throw new Error('Google Drive account changed.');
    }
    if (!cfg || !account) {
      throw new Error('Not signed in to Google Drive.');
    }
    try {
      const next = await refreshAccessToken(cfg, account.refreshToken);
      if (gen !== authGeneration) {
        throw new Error('Google Drive account changed.');
      }
      access = next;
      if (status$.value.error) {
        setStatus({ ...status$.value, error: undefined });
      }
      return next.accessToken;
    } catch (error) {
      if (gen === authGeneration) {
        const message = String((error as Error)?.message ?? error);
        if ((error as { code?: string }).code === 'invalid_grant') {
          access = null;
          await clearAccount().catch(() => {});
          signedOutBy(error);
        } else {
          setStatus({ ...status$.value, error: message });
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
  const account = await loadAccount().catch(() => null);
  access = null;
  await clearAccount();
  setStatus({ state: 'signed-out' });
  if (account) {
    revokeToken(account.refreshToken).catch(error => {
      logger.warn('gdrive: token revoke failed', error);
    });
  }
  return status$.value;
}

export const gdriveHandlers = {
  getStatus: async () => status$.value,
  startSignIn: async () => startSignIn(),
  cancelSignIn: async () => {
    authGeneration++;
    pending?.abort();
    pending = null;
    await initGDriveAccount();
    return status$.value;
  },
  signOut: async () => signOut(),
  getAccessToken: async (_e, forceRefresh?: boolean) =>
    getAccessToken(Boolean(forceRefresh)),
  getDeviceId: async () => getDeviceId(),
  keyringAvailable: async () => keyringAvailable(),
  setSendsLastChanges: async (e, sends: boolean) =>
    setSendsLastChanges(e.sender, sends),
  lastChangesSent: async e => lastChangesSent(e.sender),
} satisfies NamespaceHandlers;

export const gdriveEvents = {
  onStatusChanged: (fn: (status: GDriveAccountStatus) => void) => {
    const sub = status$.subscribe(fn);
    return () => sub.unsubscribe();
  },
  /** true while no app window is on screen (drives the Drive poll rate). */
  onAppHiddenChanged: (fn: (hidden: boolean) => void) => {
    watchAppVisibility();
    const sub = appHidden$.subscribe(fn);
    return () => sub.unsubscribe();
  },
  onSendLastChanges: (fn: () => void) => {
    const sub = sendLastChanges$.subscribe(fn);
    return () => sub.unsubscribe();
  },
} satisfies Record<string, MainEventRegister>;
