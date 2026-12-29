import { pauseActiveFocus } from '@tessera/core';

import {
  normalizeAccount,
  openAccountTodos,
  todosAccount,
} from '../services/accountTodos';
import { forgetAttachments } from '../services/driveSyncBlobs';
import {
  saveActiveFocus,
  saveActiveFocusUpdatedAt,
  saveSnapshot,
  saveSyncState,
} from '../services/storage';
import { reconcilePrefsWithMerged } from './driveSyncPrefs';
import { type PersistenceCtx, saveIfChanged } from './persistenceCtx';
import { allocateNextKeyNum } from './useItemCreation';

/**
 * Shows the todos of the account that signed in (null: signed out, the todos on
 * screen stay). Call it before any sync. False when the todos of the last
 * account could not be put away: those are still on screen and must not sync.
 */
export function useAccountTodos(ctx: PersistenceCtx) {
  const {
    syncStateRef,
    snapshotRef,
    activeFocusRef,
    activeFocusUpdatedAtRef,
    lastSeenFocusSigRef,
    storedSnapshotRef,
    storedSyncStateRef,
    storedFocusRef,
    setRawSnapshot,
    setSyncState,
    setActiveFocus,
    setDriveMeta,
    setPrefs,
  } = ctx;

  const resetCheckpoint = (account: string | null) => {
    const cur = syncStateRef.current;
    const prev = normalizeAccount(cur.lastSyncedAccount);
    if (prev && prev === account) return;
    const synced =
      prev || cur.lastSyncedFileId || cur.lastSyncedRevId || cur.baseSnapshot;
    if (!synced && !account) return;
    const next = {
      ...cur,
      ...(synced && {
        lastSyncedSeq: 0,
        lastSyncedFileId: null,
        lastSyncedRevId: null,
        baseSnapshot: null,
      }),
      lastSyncedAccount: account,
      account: account ?? todosAccount(cur),
    };
    syncStateRef.current = next;
    setSyncState(next);
  };

  return async (email: string | null): Promise<boolean> => {
    const account = normalizeAccount(email);
    const owner = todosAccount(syncStateRef.current);
    if (!account || !owner || account === owner) {
      resetCheckpoint(account);
      return true;
    }
    saveIfChanged(storedSnapshotRef, snapshotRef.current, saveSnapshot);
    saveIfChanged(storedSyncStateRef, syncStateRef.current, saveSyncState);
    const focus = activeFocusRef.current;
    const opened = await openAccountTodos(account, {
      snapshot: {
        ...snapshotRef.current,
        // Nobody works on it while another account is signed in.
        activeFocus: focus && pauseActiveFocus(focus),
        activeFocusUpdatedAt: activeFocusUpdatedAtRef.current || undefined,
      },
      syncState: syncStateRef.current,
    });
    if (!opened) return false;
    forgetAttachments();

    const { snapshot, syncState, moved } = opened;
    if (moved) {
      saveIfChanged(storedSnapshotRef, snapshot, saveSnapshot);
      saveIfChanged(storedSyncStateRef, syncState, saveSyncState);
    }
    storedSnapshotRef.current = snapshot;
    storedSyncStateRef.current = syncState;
    snapshotRef.current = snapshot;
    syncStateRef.current = syncState;
    setRawSnapshot(snapshot);
    setSyncState(syncState);

    const nextFocus = snapshot.activeFocus ?? null;
    activeFocusUpdatedAtRef.current = snapshot.activeFocusUpdatedAt ?? 0;
    lastSeenFocusSigRef.current = nextFocus
      ? `${nextFocus.itemId}:${nextFocus.running}:${nextFocus.plannedSec}:${nextFocus.interruptions.length}:${Boolean(nextFocus.completedSoundPlayed)}:${nextFocus.startedAt}:${nextFocus.lastResumedAt ?? 0}`
      : 'none';
    storedFocusRef.current = nextFocus;
    activeFocusRef.current = nextFocus;
    saveActiveFocusUpdatedAt(activeFocusUpdatedAtRef.current);
    saveActiveFocus(nextFocus);
    setActiveFocus(nextFocus);

    setDriveMeta(m => ({ ...m, lastSyncedAt: null, lastSummary: undefined }));
    // Filters and the next key number of the other todos do not fit these.
    setPrefs(p =>
      reconcilePrefsWithMerged(
        { ...p, nextKeyNum: 1 },
        snapshot,
        allocateNextKeyNum
      )
    );
    resetCheckpoint(account);
    return true;
  };
}
