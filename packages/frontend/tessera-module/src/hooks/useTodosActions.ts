import { useCallback, useEffect, useRef } from 'react';
import {
  rollOverOverdueItems,
  toLocalIsoDate,
  type TesseraItem,
} from '@tessera/core';
import { AudioEngine } from '../services/audio';
import { updateDocumentFocusTitle } from '../services/webNotifications';
import { useDeviceCodePolling } from './useDeviceCodePolling';
import { useFocusActions } from './useFocusActions';
import { useFocusBusToggle } from './useFocusBusToggle';
import { useFocusPlatform } from './useFocusPlatform';
import { useItemCreation } from './useItemCreation';
import { useItemUpdate } from './useItemUpdate';
import type { TodosBase } from './useTodosBase';
import type { TodosFocus } from './useTodosFocus';
import { useZenDraftActions } from './useZenDraftActions';

/**
 * Layer 3 of the Todos screen model: overdue roll-over, item updates and
 * creation, the Zen editor's draft actions, focus actions, Google device-code
 * polling and the platform focus surface (notification, document title).
 */
export function useTodosActions(b: TodosBase, f: TodosFocus) {
  const {
    snapshot,
    displaySnapshot,
    snapshotRef,
    prefs,
    setPrefs,
    setSnapshot,
    showToast,
    activeFocus,
    activeFocusRef,
    setActiveFocus,
    syncState,
    zenDirtyRef,
    setZenTarget,
    askDialog,
    toneSettings,
    storageHydrated,
    pendingDeviceAuth,
    setPendingDeviceAuth,
    setSyncOpen,
    oauthTokenRef,
    driveConnectedRef,
    setDriveMeta,
    runDriveSync,
    openItemRef,
  } = b;
  const {
    effectiveWorkspaceId,
    overdueItems,
    offerBreak,
    activeBreak,
    breakPrompt,
  } = f;

  const handleRollOverOverdue = useCallback(() => {
    if (!overdueItems.length) return;
    const now = Date.now();
    const todayIso = toLocalIsoDate(now);
    const rolloverOpts = { workspaceId: effectiveWorkspaceId };
    const preview = rollOverOverdueItems(
      snapshotRef.current.items,
      todayIso,
      now,
      rolloverOpts
    );
    if (preview.carriedCount === 0) return;
    setSnapshot(prev => {
      const next = rollOverOverdueItems(
        prev.items,
        todayIso,
        now,
        rolloverOpts
      );
      return next.carriedCount > 0
        ? { ...prev, updatedAt: now, items: next.items }
        : prev;
    });
    AudioEngine.playPop(580, 0.06);
    showToast(
      `Moved ${preview.carriedCount} overdue ${preview.carriedCount === 1 ? 'task' : 'tasks'} to Today`
    );
  }, [
    overdueItems.length,
    effectiveWorkspaceId,
    setSnapshot,
    snapshotRef,
    showToast,
  ]);

  const applyItemUpdateWithWip = useItemUpdate({
    prefs,
    snapshotRef,
    activeFocusRef,
    setActiveFocus,
    setSnapshot,
    showToast,
  });
  const startFocusRef = useRef<
    (itemOrId: string | TesseraItem) => Promise<void>
  >(async () => {});
  const requestStartFocus = useCallback((item: TesseraItem) => {
    void startFocusRef.current(item);
  }, []);
  const creation = useItemCreation({
    snapshot: displaySnapshot,
    snapshotRef,
    prefs,
    activeFocusRef,
    setPrefs,
    setActiveFocus,
    setSnapshot,
    deviceId: syncState.deviceId,
    onRequestStartFocus: requestStartFocus,
  });
  const { allocateNextKeyNum, buildItemObject } = creation;
  const zenActions = useZenDraftActions({
    snapshot,
    snapshotRef,
    prefs,
    activeFocusRef,
    zenDirtyRef,
    setActiveFocus,
    setPrefs,
    setSnapshot,
    setZenTarget,
    askDialog,
    showToast,
    allocateNextKeyNum,
    buildItemObject,
    deviceId: syncState.deviceId,
    onRequestStartFocus: requestStartFocus,
  });
  openItemRef.current = zenActions.openItemInZen;

  const focusActions = useFocusActions({
    snapshot,
    snapshotRef,
    activeFocusRef,
    setActiveFocus,
    setSnapshot,
    askDialog,
    applyItemUpdateWithWip,
    showToast,
    toneSettings,
    singleWipMode: prefs.singleWipMode !== false,
    deviceId: syncState.deviceId,
    onFocusFinished: offerBreak,
  });
  startFocusRef.current = focusActions.handleStartFocus;
  useFocusBusToggle(startFocusRef, activeFocusRef);

  const pollDeviceOnceRef = useDeviceCodePolling({
    pendingDeviceAuth,
    setPendingDeviceAuth,
    setSyncOpen,
    oauthTokenRef,
    driveConnectedRef,
    setDriveMeta,
    runDriveSync,
    showToast,
  });

  const activeFocusItem = useFocusPlatform(
    snapshot,
    activeFocus,
    setActiveFocus,
    setSnapshot,
    toneSettings,
    showToast,
    storageHydrated,
    syncState.deviceId
  );
  useEffect(() => {
    updateDocumentFocusTitle(activeFocus, activeFocusItem, activeBreak);
  }, [activeFocus, activeFocusItem, activeBreak]);
  const hasFloatingFocusBar = Boolean(
    (activeFocus && activeFocusItem) || activeBreak || breakPrompt
  );

  return {
    handleRollOverOverdue,
    applyItemUpdateWithWip,
    ...creation,
    ...zenActions,
    ...focusActions,
    pollDeviceOnceRef,
    activeFocusItem,
    hasFloatingFocusBar,
  };
}

export type TodosActions = ReturnType<typeof useTodosActions>;
