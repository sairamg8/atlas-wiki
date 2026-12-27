import {
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { atlasBus, atlasSyncCoordinator } from '@atlas/shared';
import type { ActiveFocusState, PersistedSyncState } from '@tessera/core';
import { tickActiveFocus } from '@tessera/core';
import type { DriveSyncEffectDependencies } from './useDriveSyncEffects';

/**
 * Last effect of useDriveSyncEffects: follow coordinator reachability, push
 * pending edits when the app is hidden (or hidden to the tray), and pull on
 * return to the foreground. The refs are created by useDriveSyncEffects.
 */
export function useDriveSyncVisibility({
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
}: {
  runDriveSync: DriveSyncEffectDependencies['runDriveSync'];
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setIsOnline: Dispatch<SetStateAction<boolean>>;
  backoffAttemptRef: MutableRefObject<number>;
  retryTimerRef: MutableRefObject<number | null>;
  lastPullAtRef: MutableRefObject<number>;
  driveConnectedRef: MutableRefObject<boolean>;
  syncStateRef: MutableRefObject<PersistedSyncState>;
  storageHydratedRef: MutableRefObject<boolean>;
  hasPendingDeviceAuthRef: MutableRefObject<boolean>;
  hasPendingConflictsRef: MutableRefObject<boolean>;
}) {
  // Coordinator reachability sync & visibility-return pull (only when Automatic Sync is enabled)
  useEffect(() => {
    let prevOnline = atlasSyncCoordinator.getTelemetry().reachability.online;
    setIsOnline(prevOnline);
    const unsubReachability = atlasSyncCoordinator.subscribe(snap => {
      const nextOnline = snap.reachability.online;
      if (nextOnline === prevOnline) return;
      prevOnline = nextOnline;
      setIsOnline(nextOnline);
      // useTodosSync handles the pull on the online transition.
      if (nextOnline) backoffAttemptRef.current = 0;
    });
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (
          storageHydratedRef.current &&
          atlasBus.isAutoSyncEnabled() &&
          !hasPendingDeviceAuthRef.current &&
          !hasPendingConflictsRef.current &&
          driveConnectedRef.current &&
          atlasSyncCoordinator.getTelemetry().reachability.online &&
          syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq
        ) {
          void runDriveSync({
            silent: true,
            uploadIfClean: true,
            metadataOnlyCheck: true,
          });
        }
        return;
      }
      if (document.visibilityState === 'visible') {
        setActiveFocus(cur =>
          cur && cur.running ? tickActiveFocus(cur, Date.now()).next : cur
        );
        if (
          storageHydratedRef.current &&
          atlasBus.isAutoSyncEnabled() &&
          !atlasBus.isOffline() &&
          !hasPendingDeviceAuthRef.current &&
          !hasPendingConflictsRef.current &&
          driveConnectedRef.current &&
          atlasSyncCoordinator.getTelemetry().reachability.online &&
          Date.now() - lastPullAtRef.current > 5_000
        ) {
          void runDriveSync({
            silent: true,
            metadataOnlyCheck: true,
            uploadIfClean:
              syncStateRef.current.localSeq >
              syncStateRef.current.lastSyncedSeq,
          });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // The OS reports the network is back (`online`; Android's NetworkWatcher
    // sends `atlasnetworkonline` because its WebView fires no `online`). If a
    // failed sync is waiting out its backoff, retry now instead.
    const onNetworkBack = () => {
      if (retryTimerRef.current === null) return;
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
      backoffAttemptRef.current = 0;
      if (
        storageHydratedRef.current &&
        atlasBus.isAutoSyncEnabled() &&
        !atlasBus.isOffline() &&
        !hasPendingDeviceAuthRef.current &&
        !hasPendingConflictsRef.current &&
        driveConnectedRef.current
      ) {
        void runDriveSync({
          silent: true,
          metadataOnlyCheck: true,
          uploadIfClean:
            syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq,
        });
      }
    };
    window.addEventListener('online', onNetworkBack);
    window.addEventListener('atlasnetworkonline', onNetworkBack);

    type TauriEventApi = {
      listen: <T>(
        event: string,
        handler: (event: { payload: T }) => void
      ) => Promise<() => void>;
    };
    const tauriEvent = (
      window as unknown as { __TAURI__?: { event?: TauriEventApi } }
    ).__TAURI__?.event;
    let active = true;
    let unlistenHidden: (() => void) | null = null;
    if (tauriEvent?.listen) {
      void tauriEvent
        .listen('tessera-hidden-to-tray', () => {
          if (!active) return;
          if (
            storageHydratedRef.current &&
            atlasBus.isAutoSyncEnabled() &&
            !hasPendingDeviceAuthRef.current &&
            !hasPendingConflictsRef.current &&
            driveConnectedRef.current &&
            atlasSyncCoordinator.getTelemetry().reachability.online &&
            syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq
          ) {
            void runDriveSync({
              silent: true,
              uploadIfClean: true,
              metadataOnlyCheck: true,
            });
          }
        })
        .then(stop => {
          if (active) unlistenHidden = stop;
          else stop();
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      unsubReachability();
      unlistenHidden?.();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onNetworkBack);
      window.removeEventListener('atlasnetworkonline', onNetworkBack);
    };
  }, [
    runDriveSync,
    setActiveFocus,
    setIsOnline,
    backoffAttemptRef,
    retryTimerRef,
    lastPullAtRef,
    driveConnectedRef,
    syncStateRef,
  ]);
}
