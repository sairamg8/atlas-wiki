/**
 * Atlas: the Google account used for Drive sync, behind one interface so
 * the settings UI works on every app that can sync.
 *
 * - Electron: the account lives in the main process (apps/electron/src/main/
 *   gdrive); `electronGDriveAccount` wraps its IPC handlers and events.
 * - Android: apps/android/src/gdrive implements it in the page and binds it
 *   with `bindGDriveAccount` at start-up.
 */
export interface GDriveAccountStatus {
  state: 'unconfigured' | 'signed-out' | 'pending' | 'signed-in';
  email?: string | null;
  /** Device flow: the code to type at `verificationUrl`. */
  userCode?: string;
  verificationUrl?: string;
  /** The user code was put on the clipboard. */
  codeCopied?: boolean;
  /** false = token saved without encryption. */
  tokenEncrypted?: boolean;
  /** Full text of the last error, shown as-is. */
  error?: string;
}

export interface GDriveAccount {
  getStatus(): Promise<GDriveAccountStatus>;
  /** Returns an unsubscribe function. */
  onStatusChanged(cb: (status: GDriveAccountStatus) => void): () => void;
  startSignIn(): Promise<GDriveAccountStatus>;
  cancelSignIn(): Promise<GDriveAccountStatus>;
  signOut(): Promise<GDriveAccountStatus>;
  getAccessToken(forceRefresh?: boolean): Promise<string>;
  /**
   * Desktop: `send` runs when the app was closed, and the app ends after it.
   * Returns an unsubscribe function.
   */
  onClosing?(send: () => Promise<void>): () => void;
}

let bound: GDriveAccount | null = null;

export function bindGDriveAccount(account: GDriveAccount) {
  bound = account;
}

/** Minimal shape of DesktopApiService used here (avoids a module cycle). */
interface ElectronApis {
  handler: { gdrive: any };
  events: { gdrive: any };
}

export function electronGDriveAccount(api: ElectronApis): GDriveAccount {
  const h = api.handler.gdrive;
  return {
    getStatus: () => h.getStatus(),
    onStatusChanged: cb => api.events.gdrive.onStatusChanged(cb),
    startSignIn: () => h.startSignIn(),
    cancelSignIn: () => h.cancelSignIn(),
    signOut: () => h.signOut(),
    getAccessToken: force => h.getAccessToken(force),
    onClosing: send => {
      const off = api.events.gdrive.onSendLastChanges(() => {
        send()
          .catch(console.error)
          .finally(() => h.lastChangesSent());
      });
      h.setSendsLastChanges(true);
      return () => {
        off();
        h.setSendsLastChanges(false);
      };
    },
  };
}

/** The bound account (Android), or null when this app cannot sync. */
export function getBoundGDriveAccount(): GDriveAccount | null {
  return bound;
}
