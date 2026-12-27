/**
 * Atlas: Google Drive sync bindings.
 *
 * The OAuth tokens live in the host (Electron main / Android native). The storage
 * classes in this folder only ask the host for a valid access token and a stable
 * device id, so they can run inside the nbstore worker.
 */
/** The part of a BehaviorSubject the storages need (hosts may not ship rxjs). */
export interface HostSignal<T> {
  readonly value: T;
  subscribe(fn: (value: T) => void): { unsubscribe(): void };
}

export interface GDriveApis {
  /**
   * Return a valid OAuth access token with the `drive.file` scope.
   * `forceRefresh` is set after Drive answered 401 with the previous token.
   */
  getAccessToken(forceRefresh?: boolean): Promise<string>;
  /** A stable id for this installation; used to name per-device files. */
  getDeviceId(): Promise<string>;
  /** Workers cannot read the host document's visibility themselves. */
  hidden$?: HostSignal<boolean>;
  /** Time between two polls while the app is hidden, if not 30 s. */
  hiddenPollMs?: number;
  /**
   * Fires when the host learns the network is back. Android's WebView never
   * fires `online` itself, so the native shell reports it.
   */
  online$?: { subscribe(fn: () => void): { unsubscribe(): void } };
  /** Optional fetch implementation (tests use an in-memory Drive). */
  fetch?: typeof fetch;
}

const apisByScope = new Map<string, GDriveApis>();

/** `scope` only matters in tests, where several fake devices share one process. */
export function bindGDriveApis(a: GDriveApis, scope = '') {
  apisByScope.set(scope, a);
}

export function getGDriveApis(scope = ''): GDriveApis {
  const apis = apisByScope.get(scope);
  if (!apis) {
    throw new Error(
      'Google Drive sync is not available: the host did not bind GDriveApis.'
    );
  }
  return apis;
}

/** Name of the folder in the user's Drive that holds every synced workspace. */
export const GDRIVE_ROOT_FOLDER_NAME = 'Atlas Wiki Sync';
/**
 * Its name up to version 1.0.2. A folder that has it stays in use as it is: a
 * device that still runs such a version looks for no other name.
 */
export const GDRIVE_OLD_ROOT_FOLDER_NAME = 'Tessera Atlas Sync';
export const GDRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
