import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  atlasBus,
  atlasSyncCoordinator,
  type AtlasSyncResult,
} from '@atlas/shared';
import type { ActiveFocusState, PersistedSyncState } from '@tessera/core';
import { isAndroidNative } from '../services/native/tauriAndroidAdapter';
import { useDriveSyncVisibility } from './useDriveSyncVisibility';

/** Time between two checks while a desktop app is hidden. */
const HIDDEN_POLL_MS = 60_000;
/** Time between two checks while Todos is not in use, in use, and while todos change. */
const [SLOW_POLL_MS, FAST_POLL_MS, LIVE_POLL_MS] = [15_000, 5_000, 2_000];
/** After a change here or on another device the next one often follows. */
const LIVE_MS = 2 * 60_000;

export interface DriveSyncEffectDependencies {
  storageHydrated?: boolean;
  pendingSync: boolean;
  syncState: PersistedSyncState;
  driveConnected: boolean;
  fastPoll?: boolean;
  hasPendingDeviceAuth: boolean;
  hasPendingConflicts: boolean;
  isOnline: boolean;
  setIsOnline: Dispatch<SetStateAction<boolean>>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  driveConnectedRef: MutableRefObject<boolean>;
  syncStateRef: MutableRefObject<PersistedSyncState>;
  backoffAttemptRef: MutableRefObject<number>;
  lastPullAtRef: MutableRefObject<number>;
  retryTimerRef: MutableRefObject<number | null>;
  runDriveSync: (options?: {
    silent?: boolean;
    uploadIfClean?: boolean;
    metadataOnlyCheck?: boolean;
  }) => Promise<AtlasSyncResult | void>;
}

export function useDriveSyncEffects({
  storageHydrated = true,
  pendingSync,
  syncState,
  driveConnected,
  fastPoll = false,
  hasPendingDeviceAuth,
  hasPendingConflicts,
  isOnline,
  setIsOnline,
  setActiveFocus,
  driveConnectedRef,
  syncStateRef,
  backoffAttemptRef,
  lastPullAtRef,
  retryTimerRef,
  runDriveSync,
}: DriveSyncEffectDependencies) {
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(() =>
    atlasBus.isAutoSyncEnabled()
  );
  const storageHydratedRef = useRef(storageHydrated);
  storageHydratedRef.current = storageHydrated;
  const hasPendingDeviceAuthRef = useRef(hasPendingDeviceAuth);
  hasPendingDeviceAuthRef.current = hasPendingDeviceAuth;
  const hasPendingConflictsRef = useRef(hasPendingConflicts);
  hasPendingConflictsRef.current = hasPendingConflicts;

  useEffect(() => {
    setAutoSyncEnabled(atlasBus.isAutoSyncEnabled());
    return atlasBus.on('auto-sync-changed', ({ enabled }) => {
      setAutoSyncEnabled(enabled);
      if (!enabled && retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    });
  }, [retryTimerRef]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    };
  }, [retryTimerRef]);

  // Action-based dirty-debounced auto-sync (only when Automatic Sync is enabled; paused while offline or conflict queue is active)
  useEffect(() => {
    if (
      !storageHydrated ||
      !autoSyncEnabled ||
      !pendingSync ||
      !driveConnected ||
      !isOnline ||
      hasPendingConflicts ||
      atlasBus.isOffline()
    )
      return;
    const timer = window.setTimeout(() => {
      if (
        storageHydratedRef.current &&
        atlasBus.isAutoSyncEnabled() &&
        !atlasBus.isOffline()
      ) {
        void runDriveSync({
          silent: true,
          uploadIfClean: true,
          metadataOnlyCheck: true,
        });
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    storageHydrated,
    autoSyncEnabled,
    pendingSync,
    syncState.localSeq,
    driveConnected,
    isOnline,
    hasPendingConflicts,
    runDriveSync,
  ]);

  const changedAtRef = useRef(0);
  const seenRef = useRef('');
  useEffect(() => {
    const seen = `${syncState.localSeq} ${syncState.lastSyncedRevId}`;
    if (seenRef.current && seenRef.current !== seen)
      changedAtRef.current = Date.now();
    seenRef.current = seen;
  }, [syncState.localSeq, syncState.lastSyncedRevId]);

  // One timer. Check sooner when Todos is open or a task is active.
  const runSyncRef = useRef(runDriveSync);
  runSyncRef.current = runDriveSync;
  useEffect(() => {
    if (
      !storageHydrated ||
      !autoSyncEnabled ||
      !driveConnected ||
      !isOnline ||
      hasPendingConflicts ||
      hasPendingDeviceAuth
    )
      return;
    const poll = () => {
      // In the tray a desktop still rings reminders, so it has to learn that a
      // todo was completed or moved on the phone. A phone in the background
      // saves its battery instead.
      const paused =
        document.visibilityState !== 'visible' &&
        (isAndroidNative() ||
          Date.now() - lastPullAtRef.current < HIDDEN_POLL_MS);
      if (
        paused ||
        atlasBus.isOffline() ||
        !atlasBus.isAutoSyncEnabled() ||
        !atlasSyncCoordinator.getTelemetry().reachability.online
      )
        return;
      void runSyncRef.current({
        silent: true,
        metadataOnlyCheck: true,
        uploadIfClean:
          syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq,
      });
    };
    if (
      fastPoll &&
      lastPullAtRef.current &&
      Date.now() - lastPullAtRef.current > 5_000
    )
      poll();
    let timer: number;
    const wait = () => {
      const live = Date.now() - changedAtRef.current < LIVE_MS;
      timer = window.setTimeout(
        () => {
          poll();
          wait();
        },
        !fastPoll ? SLOW_POLL_MS : live ? LIVE_POLL_MS : FAST_POLL_MS
      );
    };
    wait();
    return () => window.clearTimeout(timer);
  }, [
    fastPoll,
    storageHydrated,
    autoSyncEnabled,
    driveConnected,
    isOnline,
    hasPendingConflicts,
    hasPendingDeviceAuth,
    lastPullAtRef,
    syncStateRef,
  ]);

  useEffect(() => {
    const offOffline = atlasBus.on('offline-changed', ({ offline }) => {
      if (offline) {
        if (retryTimerRef.current) {
          window.clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
        }
        return;
      }
      if (
        storageHydratedRef.current &&
        atlasBus.isAutoSyncEnabled() &&
        driveConnectedRef.current &&
        atlasSyncCoordinator.getTelemetry().reachability.online &&
        !hasPendingConflictsRef.current
      ) {
        void runDriveSync({
          silent: true,
          metadataOnlyCheck: true,
          uploadIfClean:
            syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq,
        });
      }
    });

    return offOffline;
  }, [
    driveConnectedRef,
    hasPendingConflictsRef,
    hasPendingDeviceAuthRef,
    retryTimerRef,
    runDriveSync,
    syncStateRef,
  ]);

  useDriveSyncVisibility({
    runDriveSync,
    setActiveFocus,
    setIsOnline,
    backoffAttemptRef,
    retryTimerRef,
    lastPullAtRef,
    driveConnectedRef,
    syncStateRef,
    storageHydratedRef,
    hasPendingDeviceAuthRef,
    hasPendingConflictsRef,
  });
}
