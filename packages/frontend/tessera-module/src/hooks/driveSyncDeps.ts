import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AtlasSyncResult } from '@atlas/shared';
import type {
  ActiveFocusState,
  AppPreferences,
  DriveSyncMeta,
  PersistedSyncState,
  SyncConflict,
  TesseraItem,
  TesseraSnapshot,
  ToneSettings,
} from '@tessera/core';

/** What useDriveSync and its helpers read and write (refs, setters, callbacks). */
export interface DriveSyncDependencies {
  localOAuthConfiguredRef: MutableRefObject<boolean>;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  syncStateRef: MutableRefObject<PersistedSyncState>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  activeFocusUpdatedAtRef: MutableRefObject<number>;
  accountEmailRef?: MutableRefObject<string | null>;
  oauthTokenRef: MutableRefObject<{
    accessToken: string;
    expiresAt: number;
  } | null>;
  lastSeenFocusSigRef: MutableRefObject<string>;
  driveConnectedRef: MutableRefObject<boolean>;
  drivePolicyRef: MutableRefObject<
    NonNullable<DriveSyncMeta['conflictPolicy']>
  >;
  isOnlineRef: MutableRefObject<boolean>;
  syncInFlightRef: MutableRefObject<boolean>;
  pendingResyncRef: MutableRefObject<boolean>;
  retryTimerRef: MutableRefObject<number | null>;
  backoffAttemptRef: MutableRefObject<number>;
  lastPullAtRef: MutableRefObject<number>;
  setSyncing: Dispatch<SetStateAction<boolean>>;
  setSyncError: Dispatch<SetStateAction<boolean>>;
  setLastSyncError?: Dispatch<SetStateAction<string | null>>;
  setSyncState: Dispatch<SetStateAction<PersistedSyncState>>;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  setRawSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setDriveMeta: Dispatch<SetStateAction<DriveSyncMeta>>;
  setPendingConflicts: Dispatch<SetStateAction<SyncConflict[]>>;
  setSyncOpen: Dispatch<SetStateAction<boolean>>;
  allocateNextKeyNum: (items: TesseraItem[], currentNext: number) => number;
  toneSettings: ToneSettings;
  showToast: (message: string) => void;
  onRemoteFocusCompleted?: (info: {
    itemId: string;
    itemKey: string;
    itemTitle: string;
    elapsedMin: number;
  }) => void;
}

export interface DriveSyncOptions {
  silent?: boolean;
  uploadIfClean?: boolean;
  metadataOnlyCheck?: boolean;
}

export interface QueuedSyncOptions {
  silent: boolean;
  uploadIfClean: boolean;
  metadataOnlyCheck: boolean;
}

/** One useDriveSync instance: its dependencies and its own run state. */
export interface DriveSyncRunner {
  deps: DriveSyncDependencies;
  /** Options for the extra pass requested while a sync was running. */
  queuedOptionsRef: MutableRefObject<QueuedSyncOptions | null>;
  /** First pass, then now and then: look for the Drive file again. Two new
   * devices can each make one, and their Drive folders are merged later. */
  isLocationDue: () => boolean;
  /** The hook's latest runDriveSync, for retries scheduled later. */
  runDriveSyncRef: MutableRefObject<
    (options?: DriveSyncOptions) => Promise<AtlasSyncResult>
  >;
}
