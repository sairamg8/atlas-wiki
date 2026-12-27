import { atlasBus, type AtlasSyncResult } from '@atlas/shared';
import {
  mergeSnapshots3Way,
  type DriveSyncMeta,
  type PersistedSyncState,
  type SyncConflict,
  type TesseraSnapshot,
} from '@tessera/core';
import { AudioEngine } from '../services/audio';
import type { DriveSyncResult } from '../services/driveSyncTypes';
import { buildConflictBaseSnapshot } from './driveConflictHelpers';
import type { DriveSyncDependencies } from './driveSyncDeps';
import { applyFocusAndMergedSnapshot } from './driveSyncFocus';
import { reconcilePrefsFromMerged } from './driveSyncPrefs';

/** One Drive round trip of a sync pass, and what was captured before it. */
export interface SyncAttempt {
  deps: DriveSyncDependencies;
  res: DriveSyncResult;
  /** Exactly what was sent to Drive. */
  localPayload: TesseraSnapshot;
  capturedSeq: number;
  capturedBase: PersistedSyncState['baseSnapshot'];
  policy: NonNullable<DriveSyncMeta['conflictPolicy']>;
  passSilent: boolean;
}

/**
 * Drive reported conflicts: apply what merged cleanly (re-merging edits made
 * during the request), keep the conflicted fields' base, and ask the user.
 */
export function applyConflictResult(a: SyncAttempt): AtlasSyncResult {
  const { deps, res, capturedSeq, capturedBase, policy } = a;
  const {
    setSyncError,
    setLastSyncError,
    syncStateRef,
    snapshotRef,
    activeFocusRef,
    activeFocusUpdatedAtRef,
    pendingResyncRef,
    setSyncState,
    setSyncOpen,
    setPendingConflicts,
  } = deps;
  setSyncError(false);
  setLastSyncError?.(null);
  let conflictsToPrompt = res.conflicts;
  let mergedToApply = res.merged;
  if (syncStateRef.current.localSeq !== capturedSeq && res.remoteSnapshot) {
    const latestLocalPayload: TesseraSnapshot = {
      ...snapshotRef.current,
      activeFocus: activeFocusRef.current,
      activeFocusUpdatedAt: activeFocusUpdatedAtRef.current || undefined,
    };
    const reMerged = mergeSnapshots3Way(
      capturedBase,
      latestLocalPayload,
      res.remoteSnapshot,
      policy
    );
    mergedToApply = reMerged.merged;
    conflictsToPrompt = reMerged.conflicts;
    pendingResyncRef.current = conflictsToPrompt.length === 0;
  }
  reconcilePrefsFromMerged(deps, mergedToApply);
  applyFocusAndMergedSnapshot(deps, mergedToApply);
  const nextSyncState: PersistedSyncState = {
    ...syncStateRef.current,
    lastSyncedFileId: res.remoteFileId ?? syncStateRef.current.lastSyncedFileId,
    lastSyncedRevId: res.remoteRevId ?? syncStateRef.current.lastSyncedRevId,
    baseSnapshot: buildConflictBaseSnapshot(
      capturedBase,
      res.remoteSnapshot,
      conflictsToPrompt
    ),
  };
  syncStateRef.current = nextSyncState;
  setSyncState(nextSyncState);
  setSyncOpen(false);
  setPendingConflicts(conflictsToPrompt);
  const result: AtlasSyncResult = {
    ok: false,
    status: 'conflicts',
    message: `${conflictsToPrompt.length} Action conflict${conflictsToPrompt.length === 1 ? '' : 's'} require resolution`,
  };
  atlasBus.appendSyncLog({
    source: 'action',
    level: 'warn',
    message: result.message,
  });
  return result;
}

/**
 * Drive reported a clean sync: record the checkpoint, apply the merged data
 * (re-merging edits made during the request), and report the summary.
 * `result` is undefined when the caller's previous result still stands.
 */
export function applySyncedResult(a: SyncAttempt): {
  result?: AtlasSyncResult;
  hadConflicts: boolean;
} {
  const { deps, res, localPayload, capturedSeq, capturedBase, policy } = a;
  const passSilent = a.passSilent;
  const {
    backoffAttemptRef,
    setSyncError,
    setLastSyncError,
    setDriveMeta,
    syncStateRef,
    snapshotRef,
    activeFocusRef,
    activeFocusUpdatedAtRef,
    accountEmailRef,
    setSyncState,
    setSyncOpen,
    setPendingConflicts,
    pendingResyncRef,
    driveConnectedRef,
    toneSettings,
    showToast,
  } = deps;

  backoffAttemptRef.current = 0;
  const attachmentError = res.attachmentError ?? null;
  setSyncError(attachmentError !== null);
  setLastSyncError?.(attachmentError);

  // A revision-only hit has no data to merge, re-serialize or write
  // to IndexedDB. Never replace edits made while the check ran.
  if (
    res.merged === localPayload &&
    !res.remoteSnapshot &&
    !res.uploaded &&
    res.remoteFileId
  ) {
    setDriveMeta(m => ({
      ...m,
      lastSyncedAt: Date.now(),
      lastSummary: 'Up to date',
    }));
    return { hadConflicts: false };
  }

  // Check if user edited locally while fetch was in flight
  if (syncStateRef.current.localSeq !== capturedSeq) {
    const latestLocalPayload: TesseraSnapshot = {
      ...snapshotRef.current,
      activeFocus: activeFocusRef.current,
      activeFocusUpdatedAt: activeFocusUpdatedAtRef.current || undefined,
    };
    const reMerged = res.remoteSnapshot
      ? mergeSnapshots3Way(
          // A successful upload already contains our submitted
          // edits. Compare any newer changes (including undo) to
          // that submission so the response cannot restore a reverted edit.
          res.uploaded ? localPayload : capturedBase,
          latestLocalPayload,
          res.remoteSnapshot,
          policy
        )
      : {
          merged: latestLocalPayload,
          conflicts: [] as SyncConflict[],
        };
    reconcilePrefsFromMerged(deps, reMerged.merged);
    const finalizedInRace = applyFocusAndMergedSnapshot(deps, reMerged.merged);
    let racedResult: AtlasSyncResult | undefined;
    if (reMerged.conflicts.length > 0) {
      const conflictSyncState: PersistedSyncState = {
        ...syncStateRef.current,
        lastSyncedFileId:
          res.remoteFileId ?? syncStateRef.current.lastSyncedFileId,
        lastSyncedRevId:
          res.remoteRevId ?? syncStateRef.current.lastSyncedRevId,
        lastSyncedAccount:
          accountEmailRef?.current?.trim().toLowerCase() ??
          syncStateRef.current.lastSyncedAccount ??
          null,
        baseSnapshot: buildConflictBaseSnapshot(
          capturedBase,
          res.remoteSnapshot,
          reMerged.conflicts
        ),
      };
      syncStateRef.current = conflictSyncState;
      setSyncState(conflictSyncState);
      setSyncOpen(false);
      setPendingConflicts(reMerged.conflicts);
      pendingResyncRef.current = false;
      racedResult = {
        ok: false,
        status: 'conflicts',
        message: `${reMerged.conflicts.length} Action conflict${reMerged.conflicts.length === 1 ? '' : 's'} require resolution`,
      };
      atlasBus.appendSyncLog({
        source: 'action',
        level: 'warn',
        message: racedResult.message,
      });
    } else {
      const nextSyncState: PersistedSyncState = {
        ...syncStateRef.current,
        localSeq: finalizedInRace
          ? Math.max(syncStateRef.current.localSeq, capturedSeq) + 1
          : syncStateRef.current.localSeq,
        lastSyncedSeq: capturedSeq,
        lastSyncedFileId: res.remoteFileId,
        lastSyncedRevId: res.remoteRevId,
        lastSyncedAccount:
          accountEmailRef?.current?.trim().toLowerCase() ??
          syncStateRef.current.lastSyncedAccount ??
          null,
        baseSnapshot: res.remoteSnapshot ?? reMerged.merged,
      };
      syncStateRef.current = nextSyncState;
      setSyncState(nextSyncState);
      pendingResyncRef.current = true;
    }
    return { result: racedResult, hadConflicts: racedResult !== undefined };
  }

  reconcilePrefsFromMerged(deps, res.merged);
  const finalizedDeletedFocus = applyFocusAndMergedSnapshot(deps, res.merged);
  const syncedState: PersistedSyncState = {
    ...syncStateRef.current,
    localSeq: finalizedDeletedFocus
      ? Math.max(syncStateRef.current.localSeq, capturedSeq) + 1
      : syncStateRef.current.localSeq,
    lastSyncedSeq: capturedSeq,
    lastSyncedFileId: res.remoteFileId,
    lastSyncedRevId: res.remoteRevId,
    lastSyncedAccount:
      accountEmailRef?.current?.trim().toLowerCase() ??
      syncStateRef.current.lastSyncedAccount ??
      null,
    baseSnapshot:
      res.remoteSnapshot === null && !res.uploaded
        ? syncStateRef.current.baseSnapshot
        : (res.remoteSnapshot ?? res.merged),
  };
  syncStateRef.current = syncedState;
  setSyncState(syncedState);
  if (finalizedDeletedFocus) pendingResyncRef.current = true;
  const summaryParts: string[] = [];
  if (res.stats.cloudToLocal > 0)
    summaryParts.push(`${res.stats.cloudToLocal} ↓ cloud`);
  if (res.stats.localToCloud > 0)
    summaryParts.push(`${res.stats.localToCloud} ↑ local`);
  if (res.stats.autoResolved > 0)
    summaryParts.push(`${res.stats.autoResolved} auto-merged`);
  const summaryText =
    summaryParts.length > 0 ? summaryParts.join(' · ') : 'Up to date';

  setDriveMeta(m => ({
    ...m,
    connected: driveConnectedRef.current,
    accountEmail: m.accountEmail || 'Google User',
    lastSyncedAt: Date.now(),
    syncCount: res.uploaded ? m.syncCount + 1 : m.syncCount,
    lastSummary: summaryText,
  }));

  if (!passSilent && attachmentError) {
    showToast(attachmentError);
  } else if (!passSilent) {
    AudioEngine.playCompletionTone(toneSettings);
    showToast(`Synced ✓ (${summaryText})`);
  } else if (res.stats.cloudToLocal > 0) {
    showToast(`Synced from Cloud (${summaryText})`);
  }
  const result: AtlasSyncResult = {
    ok: true,
    status: 'synced',
    message: summaryText,
  };
  atlasBus.appendSyncLog({
    source: 'action',
    level: 'success',
    message: `Action synced (${summaryText})`,
  });
  return { result, hadConflicts: false };
}
