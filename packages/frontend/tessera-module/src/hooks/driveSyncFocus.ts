import {
  computeActiveElapsedMs,
  finalizeFocusSession,
  isFocusStateEquivalent,
  isSnapshotEquivalent,
  tickActiveFocus,
  type TesseraSnapshot,
} from '@tessera/core';
import { saveActiveFocusUpdatedAt } from '../services/storage';
import type { DriveSyncDependencies } from './driveSyncDeps';

/**
 * Apply a merged snapshot and the focus it carries. Takes the remote focus
 * when it changed, reports a focus another device completed, and logs the
 * session of a local focus the merge displaced. Returns whether that logging
 * changed the snapshot (so the caller syncs again).
 */
export function applyFocusAndMergedSnapshot(
  deps: DriveSyncDependencies,
  merged: TesseraSnapshot
): boolean {
  const {
    activeFocusRef,
    activeFocusUpdatedAtRef,
    lastSeenFocusSigRef,
    syncStateRef,
    snapshotRef,
    setActiveFocus,
    setRawSnapshot,
    onRemoteFocusCompleted,
  } = deps;
  let mergedSnapshot = merged;
  let finalizedLocallyDeletedFocus = false;
  const rawRemoteFocus = merged.activeFocus ?? null;
  const remoteItem = rawRemoteFocus
    ? merged.items.find(i => i.id === rawRemoteFocus.itemId && !i.deletedAt)
    : undefined;
  const remoteItemAlive = Boolean(
    remoteItem &&
    rawRemoteFocus &&
    !(
      remoteItem.status === 'done' &&
      remoteItem.updatedAt >
        Math.max(
          rawRemoteFocus.startedAt || 0,
          rawRemoteFocus.lastResumedAt ?? 0
        )
    )
  );
  const normalizedFocus = (remoteItemAlive ? rawRemoteFocus : null)?.running
    ? tickActiveFocus(rawRemoteFocus!, Date.now()).next
    : remoteItemAlive
      ? rawRemoteFocus
      : null;
  const focusChanged = !isFocusStateEquivalent(
    activeFocusRef.current,
    normalizedFocus
  );
  const focusTsNewer =
    (merged.activeFocusUpdatedAt ?? 0) > activeFocusUpdatedAtRef.current;

  if (focusChanged || focusTsNewer) {
    activeFocusUpdatedAtRef.current = Math.max(
      activeFocusUpdatedAtRef.current,
      merged.activeFocusUpdatedAt ?? 0
    );
    saveActiveFocusUpdatedAt(activeFocusUpdatedAtRef.current);
  }

  if (focusChanged) {
    lastSeenFocusSigRef.current = normalizedFocus
      ? `${normalizedFocus.itemId}:${normalizedFocus.running}:${normalizedFocus.plannedSec}:${normalizedFocus.interruptions.length}:${Boolean(normalizedFocus.completedSoundPlayed)}:${normalizedFocus.startedAt}:${normalizedFocus.lastResumedAt ?? 0}`
      : 'none';
    const previousLocalFocus = activeFocusRef.current;
    activeFocusRef.current = normalizedFocus;
    setActiveFocus(normalizedFocus);

    const wasRemoteOwned = Boolean(
      previousLocalFocus?.deviceId &&
      previousLocalFocus.deviceId !== syncStateRef.current.deviceId
    );
    if (wasRemoteOwned && previousLocalFocus) {
      const targetItem = merged.items.find(
        it => it.id === previousLocalFocus.itemId
      );
      const prevSessionIds = new Set(
        snapshotRef.current.sessions.map(s => s.id)
      );
      const newCompletedSession = merged.sessions.find(
        s =>
          !prevSessionIds.has(s.id) &&
          s.itemId === previousLocalFocus.itemId &&
          s.completed &&
          !s.deletedAt
      );
      const completedRemotely =
        (!normalizedFocus &&
          (targetItem?.status === 'done' || Boolean(newCompletedSession))) ||
        Boolean(
          normalizedFocus &&
          normalizedFocus.itemId === previousLocalFocus.itemId &&
          !previousLocalFocus.completedSoundPlayed &&
          normalizedFocus.completedSoundPlayed &&
          !normalizedFocus.running &&
          normalizedFocus.remainingSec === 0
        );
      if (completedRemotely) {
        onRemoteFocusCompleted?.({
          itemId: previousLocalFocus.itemId,
          itemKey: targetItem?.key ?? 'Task',
          itemTitle: targetItem?.title ?? 'Focus task',
          elapsedMin:
            newCompletedSession?.actualMinutes ??
            Math.max(
              1,
              Math.round(
                (normalizedFocus?.plannedSec ?? previousLocalFocus.plannedSec) /
                  60
              )
            ),
        });
      }
    }

    const displacedLocalFocusItem =
      previousLocalFocus &&
      !wasRemoteOwned &&
      previousLocalFocus.itemId !== normalizedFocus?.itemId
        ? merged.items.find(item => item.id === previousLocalFocus.itemId)
        : null;
    if (
      previousLocalFocus &&
      displacedLocalFocusItem &&
      previousLocalFocus.itemId !== normalizedFocus?.itemId
    ) {
      const alreadyLogged = merged.sessions.some(
        s =>
          !s.deletedAt &&
          s.itemId === previousLocalFocus.itemId &&
          s.startTime === previousLocalFocus.startedAt
      );
      if (!alreadyLogged) {
        const now = Date.now();
        const elapsedSec = Math.floor(
          computeActiveElapsedMs(previousLocalFocus, now) / 1000
        );
        if (elapsedSec >= 15) {
          const session = finalizeFocusSession(
            previousLocalFocus,
            displacedLocalFocusItem,
            false,
            now
          );
          mergedSnapshot = {
            ...merged,
            updatedAt: now,
            sessions: [session, ...merged.sessions],
            items: merged.items.map(item =>
              item.id === displacedLocalFocusItem.id
                ? {
                    ...item,
                    loggedMin: item.loggedMin + session.actualMinutes,
                    updatedAt: now,
                  }
                : item
            ),
          };
          finalizedLocallyDeletedFocus = true;
        }
      }
    }
  }
  if (!isSnapshotEquivalent(snapshotRef.current, mergedSnapshot)) {
    snapshotRef.current = mergedSnapshot;
    setRawSnapshot(mergedSnapshot);
  }
  return finalizedLocallyDeletedFocus;
}
