import {
  useCallback,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type {
  ActiveFocusState,
  AppPreferences,
  PersistedSyncState,
  SyncConflict,
  TesseraItem,
  TesseraSnapshot,
} from '@tessera/core';
import { ALL_WORKSPACES_ID, buildImportedSnapshot } from '@tessera/core';
import { idbSaveBlob } from '../services/idbStore';
import { saveActiveFocusUpdatedAt } from '../services/storage';

interface SnapshotRestoreDependencies {
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  syncStateRef: MutableRefObject<PersistedSyncState>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setSyncState: Dispatch<SetStateAction<PersistedSyncState>>;
  setPendingConflicts: Dispatch<SetStateAction<SyncConflict[]>>;
  activeFocusUpdatedAtRef: MutableRefObject<number>;
  lastSeenFocusSigRef?: MutableRefObject<string>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setZenTarget: Dispatch<
    SetStateAction<{ item: TesseraItem; isNew: boolean } | null>
  >;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  allocateNextKeyNum: (items: TesseraItem[], currentNext: number) => number;
}

/**
 * Replaces Todos with a saved snapshot (e.g. a factory-reset backup). Every record is stamped
 * "now" by `buildImportedSnapshot`, so the restored data wins over the reset on Google Drive.
 * Returns the number of live items, or null when the JSON is not a Todos snapshot.
 */
export function useSnapshotRestore(deps: SnapshotRestoreDependencies) {
  const {
    snapshotRef,
    syncStateRef,
    setSnapshot,
    setSyncState,
    setPendingConflicts,
    activeFocusUpdatedAtRef,
    lastSeenFocusSigRef,
    setActiveFocus,
    setZenTarget,
    setPrefs,
    allocateNextKeyNum,
  } = deps;
  return useCallback(
    (snapshotJson: string): number | null => {
      let parsed: Partial<TesseraSnapshot>;
      try {
        parsed = JSON.parse(snapshotJson) as Partial<TesseraSnapshot>;
      } catch {
        return null;
      }
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed) ||
        (parsed.schemaVersion !== undefined && parsed.schemaVersion !== 1) ||
        !Array.isArray(parsed.items) ||
        !Array.isArray(parsed.workspaces)
      ) {
        return null;
      }
      const collections = [
        parsed.items,
        parsed.workspaces,
        parsed.clusters,
        parsed.tethers,
        parsed.sessions,
        parsed.whiteboards,
        parsed.boardTabs,
        parsed.deskTabs,
      ];
      for (const col of collections) {
        if (col === undefined) continue;
        if (!Array.isArray(col)) return null;
        const seen = new Set<string>();
        for (const rec of col) {
          if (
            !rec ||
            typeof rec !== 'object' ||
            Array.isArray(rec) ||
            typeof (rec as { id?: unknown }).id !== 'string' ||
            !(rec as { id: string }).id.trim() ||
            seen.has((rec as { id: string }).id)
          ) {
            return null;
          }
          seen.add((rec as { id: string }).id);
        }
      }
      const now = Math.max(Date.now(), snapshotRef.current.updatedAt + 1);
      const nextSnap = buildImportedSnapshot(
        parsed,
        snapshotRef.current,
        syncStateRef.current.baseSnapshot,
        now
      );
      setSnapshot(nextSnap);
      setSyncState(s => ({ ...s, baseSnapshot: null }));
      setPendingConflicts([]);
      activeFocusUpdatedAtRef.current = nextSnap.activeFocusUpdatedAt ?? now;
      saveActiveFocusUpdatedAt(activeFocusUpdatedAtRef.current);
      const nextFocus = nextSnap.activeFocus ?? null;
      if (lastSeenFocusSigRef) {
        lastSeenFocusSigRef.current = nextFocus
          ? `${nextFocus.itemId}:${nextFocus.running}:${nextFocus.plannedSec}:${nextFocus.interruptions.length}:${Boolean(nextFocus.completedSoundPlayed)}:${nextFocus.startedAt}:${nextFocus.lastResumedAt ?? 0}`
          : 'none';
      }
      setActiveFocus(nextFocus);
      setZenTarget(null);
      const nextKey = allocateNextKeyNum(nextSnap.items, 1);
      setPrefs(p => ({
        ...p,
        activeWorkspaceId: ALL_WORKSPACES_ID,
        nextKeyNum: nextKey,
      }));
      if (
        (parsed as { blobs?: unknown }).blobs &&
        typeof (parsed as { blobs?: unknown }).blobs === 'object' &&
        !Array.isArray((parsed as { blobs?: unknown }).blobs)
      ) {
        const blobs = (parsed as { blobs: Record<string, unknown> }).blobs;
        for (const [hash, dataUrl] of Object.entries(blobs)) {
          if (
            hash &&
            typeof dataUrl === 'string' &&
            dataUrl.startsWith('data:')
          ) {
            void idbSaveBlob(hash, dataUrl);
          }
        }
      }
      return nextSnap.items.filter(i => !i.deletedAt).length;
    },
    [
      snapshotRef,
      syncStateRef,
      setSnapshot,
      setSyncState,
      setPendingConflicts,
      activeFocusUpdatedAtRef,
      setActiveFocus,
      setZenTarget,
      setPrefs,
      allocateNextKeyNum,
    ]
  );
}
