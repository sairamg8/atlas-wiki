import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { SaveResult } from "../services/clientStorageSave.ts";
import type { ActiveFocusState, AppPreferences, DriveSyncMeta, PersistedSyncState, TesseraSnapshot } from "@tessera/core";

export interface AppPersistenceDependencies {
  snapshot: TesseraSnapshot;
  setRawSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  syncState: PersistedSyncState;
  setSyncState: Dispatch<SetStateAction<PersistedSyncState>>;
  prefs: AppPreferences;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  storageHydrated: boolean;
  setStorageHydrated: Dispatch<SetStateAction<boolean>>;
  setOauthStatusReady: Dispatch<SetStateAction<boolean>>;
  activeFocus: ActiveFocusState | null;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  driveMeta: DriveSyncMeta;
  setDriveMeta: Dispatch<SetStateAction<DriveSyncMeta>>;
  syncStateRef: MutableRefObject<PersistedSyncState>;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  activeFocusUpdatedAtRef: MutableRefObject<number>;
  setLocalOAuthConfigured: Dispatch<SetStateAction<boolean>>;
  oauthTokenRef: MutableRefObject<{ accessToken: string; expiresAt: number } | null>;
  quotaWarnedRef: MutableRefObject<boolean>;
  showToast: (message: string, opts?: { durationMs?: number }) => void;
}

/**
 * Saves a value unless `stored`, the value storage holds as far as this tab knows, is the same one.
 * A tab must never write back what it only loaded: another tab may have saved something newer.
 */
export function saveIfChanged<T, R extends SaveResult | void>(
  stored: MutableRefObject<T | undefined>,
  value: T,
  save: (value: T) => R
): R | undefined {
  if (value === stored.current) return undefined;
  stored.current = value;
  const res = save(value);
  if (res && !res.ok) {
    void res.idbPromise.then((ok) => {
      // Saved nowhere: the next flush must try again.
      if (!ok && stored.current === value) stored.current = undefined;
    });
  }
  return res;
}

/** Dependencies plus the shared bookkeeping refs used by the persistence effects. */
export interface PersistenceCtx extends AppPersistenceDependencies {
  mountPrefsRef: MutableRefObject<AppPreferences>;
  prefsRef: MutableRefObject<AppPreferences>;
  prefsDirtyBeforeHydrationRef: MutableRefObject<boolean>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  /** The values this tab last saved, or got from storage. */
  storedSnapshotRef: MutableRefObject<TesseraSnapshot | undefined>;
  storedSyncStateRef: MutableRefObject<PersistedSyncState | undefined>;
  storedPrefsRef: MutableRefObject<AppPreferences | undefined>;
  storedFocusRef: MutableRefObject<ActiveFocusState | null | undefined>;
  lastRemoteDriveMetaRef: MutableRefObject<DriveSyncMeta | null>;
  lastSeenFocusSigRef: MutableRefObject<string>;
}
