import { useCallback, useRef } from 'react';
import type { AtlasSyncResult } from '@atlas/shared';
import type {
  DriveSyncDependencies,
  DriveSyncOptions,
  DriveSyncRunner,
  QueuedSyncOptions,
} from './driveSyncDeps';
import { performDriveSync } from './driveSyncPass';

export type { DriveSyncDependencies } from './driveSyncDeps';

/**
 * Action (Todos) sync with Google Drive. One pass at a time: callers during a
 * pass join it or queue one more. The pass itself is driveSyncPass.ts.
 */
export function useDriveSync(deps: DriveSyncDependencies) {
  const {
    allocateNextKeyNum,
    setSnapshot,
    setSyncError,
    setSyncing,
    toneSettings,
    showToast,
    pendingResyncRef,
  } = deps;
  const queuedOptionsRef = useRef<QueuedSyncOptions | null>(null);
  const passCountRef = useRef(0);
  const runDriveSyncRef = useRef<DriveSyncRunner['runDriveSyncRef']['current']>(
    async () => ({ ok: false, status: 'error', message: 'Sync not ready' })
  );

  // Same memo inputs as before the split: the runner keeps this render's deps.
  const performSync = useCallback(
    (options?: DriveSyncOptions): Promise<AtlasSyncResult> =>
      performDriveSync(
        {
          deps,
          queuedOptionsRef,
          runDriveSyncRef,
          isLocationDue: () =>
            !deps.lastPullAtRef.current || ++passCountRef.current % 20 === 0,
        },
        options
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      allocateNextKeyNum,
      setSnapshot,
      setSyncError,
      setSyncing,
      toneSettings,
      showToast,
    ]
  );
  // Join the actual transfer, including the queued pass for edits made
  // during it. A second caller must see the same final failure or success.
  const active = useRef<Promise<AtlasSyncResult> | null>(null);
  const runDriveSync = useCallback(
    (options?: Parameters<typeof performSync>[0]) => {
      if (active.current) {
        // A slow request can span several timer ticks. Clean metadata checks
        // can join it, while edits and explicit refreshes still get a new pass.
        if (
          options?.silent &&
          options.metadataOnlyCheck &&
          !options.uploadIfClean
        )
          return active.current;
        const prev = queuedOptionsRef.current;
        const incomingSilent = options?.silent ?? false;
        const incomingUpload = options?.uploadIfClean ?? true;
        const incomingMetaOnly = options?.metadataOnlyCheck ?? false;
        queuedOptionsRef.current = prev
          ? {
              silent: prev.silent && incomingSilent,
              uploadIfClean: prev.uploadIfClean || incomingUpload,
              metadataOnlyCheck: prev.metadataOnlyCheck && incomingMetaOnly,
            }
          : {
              silent: incomingSilent,
              uploadIfClean: incomingUpload,
              metadataOnlyCheck: incomingMetaOnly,
            };
        pendingResyncRef.current = true;
        return active.current;
      }
      queuedOptionsRef.current = null;
      active.current = performSync(options).finally(() => {
        active.current = null;
      });
      return active.current;
    },
    [performSync, pendingResyncRef]
  );
  runDriveSyncRef.current = runDriveSync;
  const handleSyncNow = () =>
    runDriveSync({ silent: false, uploadIfClean: true });
  return { runDriveSync, handleSyncNow };
}
