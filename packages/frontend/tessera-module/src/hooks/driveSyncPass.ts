import {
  atlasBus,
  atlasSyncCoordinator,
  type AtlasSyncResult,
  classifySyncError,
  errorText,
} from '@atlas/shared';
import type { TesseraSnapshot } from '@tessera/core';
import { AudioEngine } from '../services/audio';
import { syncWithGoogleDrive } from '../services/storage';
import { createDriveTokenSource } from './driveSyncAuth';
import { scheduleSyncRetry } from './driveSyncRetry';
import type { DriveSyncOptions, DriveSyncRunner } from './driveSyncDeps';
import {
  applyConflictResult,
  applySyncedResult,
  type SyncAttempt,
} from './driveSyncOutcomes';

/**
 * One Action (Todos) sync with Google Drive: up to three Drive round trips
 * per pass, and another pass while edits or callers queued one meanwhile.
 * Results are applied by driveSyncOutcomes.ts.
 */
export async function performDriveSync(
  runner: DriveSyncRunner,
  {
    silent = false,
    uploadIfClean = true,
    metadataOnlyCheck = false,
  }: DriveSyncOptions = {}
): Promise<AtlasSyncResult> {
  const { deps } = runner;
  const {
    driveConnectedRef,
    isOnlineRef,
    retryTimerRef,
    accountEmailRef,
    syncInFlightRef,
    snapshotRef,
    syncStateRef,
    activeFocusRef,
    activeFocusUpdatedAtRef,
    pendingResyncRef,
    drivePolicyRef,
    lastPullAtRef,
    setSyncing,
    setSyncError,
    setLastSyncError,
    toneSettings,
    showToast,
  } = deps;
  if (atlasBus.isOffline()) {
    return {
      ok: false,
      status: 'error',
      message: 'Offline mode is enabled',
    };
  }
  if (silent && (!driveConnectedRef.current || !isOnlineRef.current)) {
    return {
      ok: false,
      status: 'error',
      message: 'Google Drive is disconnected or device is offline',
    };
  }

  // Let exponential backoff timers finish for silent background polls;
  // explicit manual syncs cancel the timer and run immediately.
  if (silent && retryTimerRef.current !== null) {
    return {
      ok: false,
      status: 'error',
      message: 'Waiting for retry backoff',
    };
  }
  if (retryTimerRef.current) {
    window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
  }
  const syncStartAccount = accountEmailRef?.current ?? null;
  const accountChangedMidSync = () =>
    Boolean(
      syncStartAccount &&
      accountEmailRef?.current &&
      accountEmailRef.current !== syncStartAccount
    ) || !driveConnectedRef.current;

  syncInFlightRef.current = true;
  setSyncing(true);
  atlasBus.setSyncProgress('action', {
    phase: 'Preparing Action sync',
    currentItem: `${snapshotRef.current.items.filter(i => !i.deletedAt).length} tasks`,
  });
  atlasBus.appendSyncLog({
    source: 'action',
    level: 'info',
    message: `Starting Action sync (${snapshotRef.current.items.filter(i => !i.deletedAt).length} local tasks, ${snapshotRef.current.sessions.length} focus sessions)`,
  });

  const { getFreshToken, refreshAfterUnauthorized } =
    createDriveTokenSource(deps);

  let finalResult: AtlasSyncResult = {
    ok: true,
    status: 'synced',
    message: 'Synced',
  };

  let passSilent = silent;
  let passUploadIfClean = uploadIfClean;
  let passMetadataOnlyCheck = metadataOnlyCheck;

  try {
    do {
      if (runner.queuedOptionsRef.current) {
        passSilent = runner.queuedOptionsRef.current.silent;
        passUploadIfClean = runner.queuedOptionsRef.current.uploadIfClean;
        passMetadataOnlyCheck =
          runner.queuedOptionsRef.current.metadataOnlyCheck;
        runner.queuedOptionsRef.current = null;
      }
      pendingResyncRef.current = false;
      const policy = drivePolicyRef.current;
      const token = await getFreshToken();
      if (driveConnectedRef.current && !token) {
        throw new Error(
          passSilent
            ? 'Google Drive authorization is unavailable; retrying sync'
            : 'Google Drive authorization expired — please sign in again in Drive Sync'
        );
      }

      let resolved = false;
      let hadConflicts = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        const capturedSeq = syncStateRef.current.localSeq;
        const capturedSyncState = syncStateRef.current;
        const capturedBase = capturedSyncState.baseSnapshot;
        const localPayload: TesseraSnapshot = {
          ...snapshotRef.current,
          activeFocus: activeFocusRef.current,
          activeFocusUpdatedAt: activeFocusUpdatedAtRef.current || undefined,
        };

        const res = await syncWithGoogleDrive({
          local: localPayload,
          syncState: capturedSyncState,
          accessToken: token,
          refreshToken: refreshAfterUnauthorized,
          policy,
          uploadIfClean:
            passUploadIfClean ||
            syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq,
          metadataOnlyCheck: passMetadataOnlyCheck && attempt === 0,
          retryAttachments: !passSilent && attempt === 0,
          verifyLocation: runner.isLocationDue(),
          onProgress: ev => {
            atlasBus.setSyncProgress('action', {
              phase: ev.phase,
              currentItem: ev.currentItem ?? null,
              processed: ev.processed,
              total: ev.total,
            });
            if (ev.message) {
              atlasBus.appendSyncLog({
                source: 'action',
                level: ev.level ?? 'info',
                message: ev.message,
                detail: ev.detail,
              });
            }
          },
        });

        if (res.status === 'retry_conflict') {
          // The observed revision has not been applied. Keep the last
          // successful checkpoint until a retry actually merges it.
          continue;
        }
        if (accountChangedMidSync()) {
          break;
        }
        lastPullAtRef.current = Date.now();

        if (res.status === 'local_preview') {
          setSyncError(false);
          setLastSyncError?.(null);
          if (!passSilent) {
            AudioEngine.playCompletionTone(toneSettings);
            showToast(
              `Local LWW snapshot validated (${res.merged.items.length} items · sign in to sync with Google Drive)`
            );
          }
          finalResult = {
            ok: true,
            status: 'local_preview',
            message: `Local snapshot validated (${res.merged.items.length} items)`,
          };
          resolved = true;
          break;
        }

        const roundTrip: SyncAttempt = {
          deps,
          res,
          localPayload,
          capturedSeq,
          capturedBase,
          policy,
          passSilent,
        };

        if (res.status === 'conflicts') {
          finalResult = applyConflictResult(roundTrip);
          hadConflicts = true;
          resolved = true;
          break;
        }

        // status === "synced"
        const synced = applySyncedResult(roundTrip);
        if (synced.result) finalResult = synced.result;
        if (synced.hadConflicts) hadConflicts = true;
        resolved = true;
        break;
      }

      if (!resolved) {
        finalResult = {
          ok: false,
          status: 'retry_conflict',
          message: 'Drive changed concurrently — retrying sync',
        };
        atlasBus.appendSyncLog({
          source: 'action',
          level: 'warn',
          message: finalResult.message,
        });
        if (
          atlasBus.isAutoSyncEnabled() &&
          driveConnectedRef.current &&
          isOnlineRef.current &&
          !atlasBus.isOffline()
        ) {
          scheduleSyncRetry(runner);
        }
        if (!passSilent) {
          showToast('Drive changed concurrently — please retry Sync Now');
        }
        break;
      }
      if (hadConflicts) break;
    } while (
      pendingResyncRef.current &&
      driveConnectedRef.current &&
      isOnlineRef.current &&
      !atlasBus.isOffline()
    );
    // A Drive round trip worked: the network is up, whatever the OS said.
    if (finalResult.ok) atlasSyncCoordinator.noteNetworkSuccess();
    return finalResult;
  } catch (err) {
    const errMessage = errorText(err, 'Sync failed');
    // Network failures feed reachability: two in a row mark the app offline,
    // which pauses the retry timer and starts the reachability re-check loop;
    // its first success syncs at once instead of after the backoff.
    if (classifySyncError(errMessage).kind === 'network') {
      atlasSyncCoordinator.noteNetworkFailure();
    }
    atlasBus.appendSyncLog({
      source: 'action',
      level: 'error',
      message: 'Action sync failed',
      detail: errMessage,
    });
    setSyncError(true);
    setLastSyncError?.(errMessage);
    const isNonRetryable =
      /\(400\)|unsupported|malformed|invalid snapshot|revoked or expired/i.test(
        errMessage
      );
    if (
      !isNonRetryable &&
      atlasBus.isAutoSyncEnabled() &&
      driveConnectedRef.current &&
      isOnlineRef.current &&
      !atlasBus.isOffline()
    ) {
      scheduleSyncRetry(runner);
    }
    if (!passSilent) showToast(errMessage);
    return { ok: false, status: 'error', message: errMessage };
  } finally {
    atlasBus.setSyncProgress('action', null);
    syncInFlightRef.current = false;
    setSyncing(false);
  }
}
