import { useEffect, useState } from 'react';
import type { AppPreferences, TesseraSnapshot } from '@tessera/core';
import { mergeSnapshots3Way, sanitizeSnapshot } from '@tessera/core';
import {
  DRIVE_STORAGE_KEY,
  FOCUS_STORAGE_KEY,
  FOCUS_UPDATED_AT_STORAGE_KEY,
  PREFS_STORAGE_KEY,
  SNAPSHOT_STORAGE_KEY,
  SYNC_STATE_STORAGE_KEY,
  hasLocalSnapshot,
  idbOnlyMark,
  loadActiveFocus,
  loadActiveFocusUpdatedAt,
  loadDriveMeta,
  loadPreferences,
  loadPreferencesFromIdb,
  loadSnapshot,
  loadSnapshotFromIdb,
  loadSyncState,
  loadSyncStateFromIdb,
} from '../services/storage';
import { idbWritesDone } from '../services/idbStore';
import { PREFS_UPDATED_EVENT } from '../services/clientStoragePrefs.ts';
import { FOCUS_CHANGED_EVENT } from '../services/focusRemote.ts';
import type { PersistenceCtx } from './persistenceCtx';

export function useCrossTabSync(ctx: PersistenceCtx) {
  const {
    storageHydrated,
    setRawSnapshot,
    setSyncState,
    setPrefs,
    setActiveFocus,
    setDriveMeta,
    syncStateRef,
    snapshotRef,
    activeFocusUpdatedAtRef,
    activeFocusRef,
    prefsRef,
    storedSnapshotRef,
    storedSyncStateRef,
    storedPrefsRef,
    storedFocusRef,
    lastRemoteDriveMetaRef,
    lastSeenFocusSigRef,
  } = ctx;
  const [hydration] = useState(() => {
    let done = () => {};
    const ready = new Promise<void>(resolve => (done = resolve));
    return { ready, done };
  });
  useEffect(() => {
    if (storageHydrated) hydration.done();
  }, [hydration, storageHydrated]);
  // Sync snapshot, syncState, prefs, driveMeta, and activeFocus across open browser tabs via storage events
  useEffect(() => {
    let active = true;
    /** Counts the saves of other tabs that did fit in localStorage. */
    let localSaves = 0;
    // First the copies read at start: they can be older than what is read here.
    let reading = hydration.ready;
    const applyRemoteSnapshot = (nextSnap: TesseraSnapshot) => {
      storedSnapshotRef.current = nextSnap;
      snapshotRef.current = nextSnap;
      setRawSnapshot(nextSnap);
    };
    const applyStoredFocus = () => {
      const nextFocus = loadActiveFocus();
      activeFocusUpdatedAtRef.current = loadActiveFocusUpdatedAt(
        activeFocusUpdatedAtRef.current
      );
      const applyFocus = () => {
        lastSeenFocusSigRef.current = nextFocus
          ? `${nextFocus.itemId}:${nextFocus.running}:${nextFocus.plannedSec}:${nextFocus.interruptions.length}:${Boolean(nextFocus.completedSoundPlayed)}`
          : 'none';
        storedFocusRef.current = nextFocus;
        setActiveFocus(nextFocus);
      };
      if (
        nextFocus &&
        !snapshotRef.current.items.some(
          it => it.id === nextFocus.itemId && !it.deletedAt
        )
      ) {
        void loadSnapshotFromIdb()
          .then(idbSnap => {
            if (!active) return;
            const candidate = idbSnap
              ? sanitizeSnapshot(idbSnap)
              : hasLocalSnapshot()
                ? loadSnapshot()
                : null;
            if (
              candidate &&
              candidate.updatedAt >= snapshotRef.current.updatedAt
            ) {
              applyRemoteSnapshot(candidate);
            }
            applyFocus();
          })
          .catch(() => {
            if (active) applyFocus();
          });
        return;
      }
      applyFocus();
    };
    const reloadFocusOfMissingTodo = (nextSnap: TesseraSnapshot) => {
      const curFocus = activeFocusRef.current;
      if (
        curFocus &&
        !nextSnap.items.some(it => it.id === curFocus.itemId && !it.deletedAt)
      ) {
        const nextFocus = loadActiveFocus();
        activeFocusUpdatedAtRef.current = loadActiveFocusUpdatedAt(
          activeFocusUpdatedAtRef.current
        );
        lastSeenFocusSigRef.current = nextFocus
          ? `${nextFocus.itemId}:${nextFocus.running}:${nextFocus.plannedSec}:${nextFocus.interruptions.length}:${Boolean(nextFocus.completedSoundPlayed)}`
          : 'none';
        storedFocusRef.current = nextFocus;
        setActiveFocus(nextFocus);
      }
    };
    /** Another tab made a save that localStorage refused: take it from IndexedDB. */
    const readFromIdb = async (withSnapshot: boolean) => {
      // Else it could read back an older save of this tab.
      await idbWritesDone();
      const before = snapshotRef.current;
      const syncBefore = syncStateRef.current;
      const saves = localSaves;
      const [snap, sync] = await Promise.all([
        withSnapshot ? loadSnapshotFromIdb() : null,
        loadSyncStateFromIdb(),
      ]);
      // A later save has reached this tab through localStorage.
      if (!active || localSaves !== saves) return;
      // Edited here while it was read? Then keep both, and let the result be saved.
      if (snap) {
        if (snapshotRef.current === before) snapshotRef.current = snap;
        setRawSnapshot(cur => {
          if (cur !== before)
            return mergeSnapshots3Way(before, cur, snap).merged;
          storedSnapshotRef.current = snap;
          return snap;
        });
        reloadFocusOfMissingTodo(snap);
      }
      if (sync) {
        if (syncStateRef.current === syncBefore) syncStateRef.current = sync;
        setSyncState(cur => {
          if (cur !== syncBefore)
            return {
              ...sync,
              localSeq: Math.max(cur.localSeq, sync.localSeq) + 1,
            };
          storedSyncStateRef.current = sync;
          return sync;
        });
      }
    };
    const readPrefsFromIdb = async () => {
      const before = prefsRef.current;
      const saved = await loadPreferencesFromIdb();
      if (!active || !saved || prefsRef.current !== before) return;
      // Settings in this window listens to the same event.
      window.dispatchEvent(
        new CustomEvent<AppPreferences>(PREFS_UPDATED_EVENT, {
          detail: saved.prefs,
        })
      );
    };
    const onStorage = (e: StorageEvent) => {
      const snapshotRefused = e.key === idbOnlyMark(SNAPSHOT_STORAGE_KEY);
      if (
        e.newValue &&
        (snapshotRefused || e.key === idbOnlyMark(SYNC_STATE_STORAGE_KEY))
      ) {
        reading = reading
          .then(() => readFromIdb(snapshotRefused))
          .catch(() => {});
        return;
      }
      if (e.newValue && e.key === idbOnlyMark(PREFS_STORAGE_KEY)) {
        reading = reading.then(readPrefsFromIdb).catch(() => {});
        return;
      }
      if (e.key === SNAPSHOT_STORAGE_KEY && e.newValue && hasLocalSnapshot()) {
        localSaves++;
        const nextSnap = loadSnapshot();
        applyRemoteSnapshot(nextSnap);
        reloadFocusOfMissingTodo(nextSnap);
        return;
      }
      if (e.key === SYNC_STATE_STORAGE_KEY && e.newValue) {
        localSaves++;
        const nextSync = loadSyncState();
        storedSyncStateRef.current = nextSync;
        syncStateRef.current = nextSync;
        setSyncState(nextSync);
        return;
      }
      if (e.key === PREFS_STORAGE_KEY && e.newValue) {
        const nextPrefs = loadPreferences();
        setPrefs(prev => {
          const merged = {
            ...nextPrefs,
            selectedDateIso:
              prev.timeFilter !== nextPrefs.timeFilter
                ? null
                : prev.selectedDateIso,
          };
          storedPrefsRef.current = merged;
          return merged;
        });
        return;
      }
      if (e.key === DRIVE_STORAGE_KEY && e.newValue) {
        const nextDrive = loadDriveMeta();
        lastRemoteDriveMetaRef.current = nextDrive;
        setDriveMeta(nextDrive);
        return;
      }
      if (e.key === FOCUS_UPDATED_AT_STORAGE_KEY) {
        activeFocusUpdatedAtRef.current = loadActiveFocusUpdatedAt(
          activeFocusUpdatedAtRef.current
        );
        return;
      }
      if (e.key === FOCUS_STORAGE_KEY) applyStoredFocus();
    };
    const onPrefsEvent = (e: Event) => {
      const nextPrefs = (
        e as CustomEvent<import('@tessera/core').AppPreferences>
      ).detail;
      if (!nextPrefs) return;
      setPrefs(prev => {
        const merged = {
          ...nextPrefs,
          selectedDateIso:
            prev.timeFilter !== nextPrefs.timeFilter
              ? null
              : prev.selectedDateIso,
        };
        storedPrefsRef.current = merged;
        return merged;
      });
    };
    window.addEventListener('storage', onStorage);
    // The sidebar writes in this window, where `storage` does not fire.
    window.addEventListener(FOCUS_CHANGED_EVENT, applyStoredFocus);
    window.addEventListener(PREFS_UPDATED_EVENT, onPrefsEvent);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(FOCUS_CHANGED_EVENT, applyStoredFocus);
      window.removeEventListener(PREFS_UPDATED_EVENT, onPrefsEvent);
    };
  }, []);
}
