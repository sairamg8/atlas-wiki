import { useEffect, useMemo, useRef } from 'react';
import { atlasBus } from '@atlas/shared';
import { createBlankSnapshot, rollOverOverdueItems } from '@tessera/core';
import { useAtlasBridge } from './useAtlasBridge';
import { upNext, useAutoStartNext } from './useAutoStartNext';
import { useLocalDayKey } from './useLocalDayKey';
import { useSnapshotRestore } from './useSnapshotRestore';
import type { TodosActions } from './useTodosActions';
import type { TodosBase } from './useTodosBase';
import type { TodosFocus } from './useTodosFocus';
import { useWorkspaceReset } from './useWorkspaceReset';

/**
 * Layer 4 of the Todos screen model: daily carry-forward of unfinished
 * todos, the "up next" list and auto-start of the next task after a focus,
 * workspace reset/restore, and the bridge that exposes Todos to Atlas.
 */
export function useTodosLifecycle(
  b: TodosBase,
  f: TodosFocus,
  a: TodosActions
) {
  const {
    storageHydrated,
    initialCloudSyncSettled,
    prefs,
    setPrefs,
    snapshot,
    snapshotRef,
    setSnapshot,
    showToast,
    zenTarget,
    activeFocus,
    pendingConflicts,
    syncState,
    syncStateRef,
    setSyncState,
    setPendingConflicts,
    activeFocusUpdatedAtRef,
    lastSeenFocusSigRef,
    zenDirtyRef,
    setActiveFocus,
    setZenTarget,
    driveMeta,
    syncing,
    syncError,
    lastSyncError,
    driveConnectedRef,
    oauthTokenRef,
    setDriveMeta,
    setLocalOAuthConfigured,
    setPreviewAttachment,
    runDriveSync,
  } = b;
  const { workspaceItems, activeBreak } = f;
  const {
    activeFocusItem,
    allocateNextKeyNum,
    commitNewItem,
    openItemInZen,
    handleCompleteFocus,
    handleStartFocus,
  } = a;

  const dayKey = useLocalDayKey();
  const lastAutoCarrySigRef = useRef<string>('');
  useEffect(() => {
    if (
      !storageHydrated ||
      !initialCloudSyncSettled ||
      prefs.autoCarryForwardTodos === false
    )
      return;
    const sig = `${dayKey}:${snapshot.items.length}:${snapshot.updatedAt}`;
    if (lastAutoCarrySigRef.current === sig) return;
    lastAutoCarrySigRef.current = sig;
    const now = Date.now();
    const preview = rollOverOverdueItems(snapshot.items, dayKey, now);
    if (preview.carriedCount === 0) return;
    setSnapshot(prev => {
      const next = rollOverOverdueItems(prev.items, dayKey, now);
      return next.carriedCount > 0
        ? { ...prev, updatedAt: now, items: next.items }
        : prev;
    });
    showToast(
      `Carried forward ${preview.carriedCount} unfinished ${preview.carriedCount === 1 ? 'task' : 'tasks'} to Today`
    );
  }, [
    storageHydrated,
    initialCloudSyncSettled,
    dayKey,
    prefs.autoCarryForwardTodos,
    snapshot.items,
    snapshot.updatedAt,
    setSnapshot,
    showToast,
  ]);

  const upNextTodayItems = useMemo(
    () =>
      activeFocusItem ? upNext(workspaceItems, activeFocusItem.id, dayKey) : [],
    [activeFocusItem, workspaceItems, dayKey]
  );

  // Sync live Zen target item when snapshot updates externally
  const liveZenItem = useMemo(() => {
    if (!zenTarget) return null;
    if (zenTarget.isNew) return zenTarget.item;
    return (
      snapshot.items.find(i => i.id === zenTarget.item.id && !i.deletedAt) ??
      null
    );
  }, [zenTarget, snapshot.items]);

  const deskTabs = snapshot.deskTabs ?? createBlankSnapshot().deskTabs!;
  const activeConflict = pendingConflicts[0] ?? null;

  useEffect(() => {
    if (pendingConflicts.length === 0) {
      atlasBus.clearConflictSyncLogs('action');
    }
  }, [pendingConflicts.length]);

  const startNextTask = useAutoStartNext({
    prefs,
    snapshotRef,
    busy: Boolean(activeFocus || activeBreak),
    showToast,
    start: item => void handleStartFocus(item.id),
  });
  /** "Complete" in the focus-complete dialog, the focus bar and the Android notification. */
  const completeFocusTask = () => {
    const nextTask = upNextTodayItems[0];
    const doneId = activeFocus?.itemId;
    handleCompleteFocus();
    startNextTask(nextTask, doneId);
  };

  const resetTesseraBlank = useWorkspaceReset({
    snapshot,
    syncState,
    setSnapshot,
    setSyncState,
    setPendingConflicts,
    activeFocusUpdatedAtRef,
    lastSeenFocusSigRef,
    zenDirtyRef,
    setActiveFocus,
    setZenTarget,
    setPrefs,
  });
  const restoreTesseraSnapshot = useSnapshotRestore({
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
  });
  useAtlasBridge({
    snapshot,
    snapshotRef,
    driveMeta,
    syncing,
    syncError,
    lastSyncError,
    conflictCount: pendingConflicts.length,
    driveConnectedRef,
    oauthTokenRef,
    setDriveMeta,
    setLocalOAuthConfigured,
    setPreviewAttachment,
    setPrefs,
    resetTesseraBlank,
    restoreTesseraSnapshot,
    runDriveSync,
    commitNewItem,
    openItemInZen,
    showToast,
  });

  return {
    upNextTodayItems,
    liveZenItem,
    deskTabs,
    activeConflict,
    completeFocusTask,
    // The screen's own Complete button takes the place of the plain action.
    handleCompleteFocus: completeFocusTask,
  };
}

export type TodosLifecycle = ReturnType<typeof useTodosLifecycle>;
