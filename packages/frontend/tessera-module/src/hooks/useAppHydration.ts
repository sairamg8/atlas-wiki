import { useEffect } from 'react';
import { sanitizeSnapshot } from '@tessera/core';
import {
  PREFS_STORAGE_KEY,
  SNAPSHOT_STORAGE_KEY,
  SYNC_STATE_STORAGE_KEY,
  hasLocalSnapshot,
  isIdbOnly,
  loadPreferencesFromIdb,
  loadPreferencesUpdatedAt,
  loadSnapshotFromIdb,
  loadSnapshotFromNative,
  loadSyncStateFromIdb,
  loadSyncStateFromNative,
  saveActiveFocus,
  saveActiveFocusUpdatedAt,
} from '../services/storage';
import { idbReadError } from '../services/idbStore';
import {
  reconcileHydratedSnapshot,
  reconcilePersistedSnapshots,
  shouldHydrateSyncState,
} from './persistenceHydration';
import type { PersistenceCtx } from './persistenceCtx';

export function useAppHydration(ctx: PersistenceCtx) {
  const {
    setRawSnapshot,
    setSyncState,
    setPrefs,
    setStorageHydrated,
    setActiveFocus,
    syncStateRef,
    snapshotRef,
    activeFocusUpdatedAtRef,
    prefsDirtyBeforeHydrationRef,
    activeFocusRef,
    storedSnapshotRef,
    storedSyncStateRef,
    storedPrefsRef,
    storedFocusRef,
    lastSeenFocusSigRef,
    showToast,
  } = ctx;
  // Hydrate larger/newer snapshot or syncState from IndexedDB & native Rust storage on initial mount
  useEffect(() => {
    let active = true;
    let blockHydrated = false;
    const mountSeq = syncStateRef.current.localSeq;
    const hadLocalSnapshotOnMount = hasLocalSnapshot();
    const mountSnapshot = snapshotRef.current;
    // True when localStorage refused the last save: IndexedDB then wins, and is not written back.
    const snapshotIsOld = isIdbOnly(SNAPSHOT_STORAGE_KEY);
    const syncStateIsOld = isIdbOnly(SYNC_STATE_STORAGE_KEY);
    void (async () => {
      try {
        const [idbSnap, idbSync, idbPrefs, nativeSnap, nativeSync] =
          await Promise.all([
            loadSnapshotFromIdb(),
            loadSyncStateFromIdb(),
            loadPreferencesFromIdb(),
            loadSnapshotFromNative(),
            loadSyncStateFromNative(),
          ]);
        if (!active) return;
        // Edits made while it was read count up from `mountSeq`.
        const seqBefore = syncStateRef.current.localSeq;
        if (
          idbPrefs &&
          !prefsDirtyBeforeHydrationRef.current &&
          idbPrefs.updatedAt > loadPreferencesUpdatedAt()
        ) {
          if (isIdbOnly(PREFS_STORAGE_KEY))
            storedPrefsRef.current = idbPrefs.prefs;
          setPrefs(idbPrefs.prefs);
        }

        const bestPersistedSync =
          nativeSync &&
          (!idbSync ||
            nativeSync.localSeq > idbSync.localSeq ||
            (nativeSync.localSeq === idbSync.localSeq &&
              nativeSync.lastSyncedSeq > idbSync.lastSyncedSeq))
            ? nativeSync
            : idbSync;
        if (
          bestPersistedSync &&
          ((syncStateIsOld && seqBefore === mountSeq) ||
            shouldHydrateSyncState(
              syncStateRef.current,
              bestPersistedSync,
              mountSeq
            ))
        ) {
          if (syncStateIsOld && bestPersistedSync === idbSync)
            storedSyncStateRef.current = idbSync;
          setSyncState(bestPersistedSync);
        }

        const bestPersistedSnap = reconcilePersistedSnapshots(
          nativeSnap,
          idbSnap
        );
        const reconciledSnap = reconcileHydratedSnapshot(
          snapshotRef.current,
          bestPersistedSnap,
          hadLocalSnapshotOnMount,
          seqBefore,
          mountSeq,
          snapshotIsOld ? mountSnapshot : null
        );
        if (reconciledSnap) {
          const clean = sanitizeSnapshot(reconciledSnap);
          if (snapshotIsOld && reconciledSnap === idbSnap)
            storedSnapshotRef.current = clean;
          setRawSnapshot(clean);
          const cleanFocusUpdatedAt = clean.activeFocusUpdatedAt ?? 0;
          if (
            cleanFocusUpdatedAt > activeFocusUpdatedAtRef.current ||
            (!activeFocusRef.current && clean.activeFocus)
          ) {
            const hydratedFocus = clean.activeFocus ?? null;
            activeFocusUpdatedAtRef.current = cleanFocusUpdatedAt;
            saveActiveFocusUpdatedAt(cleanFocusUpdatedAt);
            lastSeenFocusSigRef.current = hydratedFocus
              ? `${hydratedFocus.itemId}:${hydratedFocus.running}:${hydratedFocus.plannedSec}:${hydratedFocus.interruptions.length}:${Boolean(hydratedFocus.completedSoundPlayed)}:${hydratedFocus.startedAt}:${hydratedFocus.lastResumedAt ?? 0}`
              : 'none';
            storedFocusRef.current = hydratedFocus;
            setActiveFocus(hydratedFocus);
            saveActiveFocus(hydratedFocus);
          }
        }
        const readError = idbReadError(SNAPSHOT_STORAGE_KEY);
        if (
          (!hadLocalSnapshotOnMount || snapshotIsOld) &&
          !bestPersistedSnap &&
          readError &&
          seqBefore === mountSeq
        ) {
          // Do not mark storage hydrated with an empty or old snapshot when IndexedDB could
          // not be read, so auto-persistence cannot overwrite the newer data in there.
          blockHydrated = true;
          showToast(
            `Your saved todos could not be read: ${readError}. Restart Atlas; until then changes are not saved.`,
            { durationMs: 60_000 }
          );
          return;
        }
      } catch {
        // Fallback to localStorage-hydrated state when IndexedDB/native read fails
      } finally {
        if (active && !blockHydrated) setStorageHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
}
