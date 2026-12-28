import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { atlasBus } from '@atlas/shared';
import { enterOvertime } from '@tessera/core';
import { consumePendingAndroidFocusActions } from '../services/nativeBridge';
import { replayPendingNativeFocusActions } from './nativeFocusReconcile';
import type { NativeFocusWindow } from './useNativeFocusFallback';
import { useAndroidBackHandler } from './useAndroidBackHandler';
import { useAndroidUi } from './useAndroidUi';
import { useAtlasNavigation } from './useAtlasNavigation';
import type { TodosActions } from './useTodosActions';
import type { TodosBase } from './useTodosBase';
import type { TodosFocus } from './useTodosFocus';
import type { TodosLifecycle } from './useTodosLifecycle';

/**
 * Layer 5 of the Todos screen model: the Android shell (sheets, back
 * gesture), Atlas navigation and command palette, and the bridge for focus
 * actions taken from the Android notification.
 */
export function useTodosPlatform(
  b: TodosBase,
  f: TodosFocus,
  a: TodosActions,
  l: Pick<TodosLifecycle, 'completeFocusTask'>
) {
  const {
    isActive,
    zenTarget,
    prefs,
    setPrefs,
    dialogConfig,
    closeDialog,
    previewAttachment,
    setPreviewAttachment,
    pendingConflicts,
    setPendingConflicts,
    boardWizardOpen,
    setBoardWizardOpen,
    tonesOpen,
    setTonesOpen,
    syncOpen,
    setSyncOpen,
    cmdOpen,
    setCmdOpen,
    storageHydrated,
    setActiveFocus,
    activeFocusRef,
    syncState,
    nativeFocusFallback,
  } = b;
  const {
    focusCompleteOpen,
    handleDismissFocusComplete,
    attemptCloseZen,
    deferConflicts,
    stopAllAlarms,
    drainPendingNativeActionsRef,
    setDismissedCompletionKey,
  } = f;
  const {
    hasFloatingFocusBar,
    activeFocusItem,
    applyItemUpdateWithWip,
    handleCompleteFocus,
    handleContinueOvertime,
    handleStartFocus,
  } = a;

  const { completeFocusTask } = l;

  const androidUiState = useAndroidUi(
    hasFloatingFocusBar,
    Boolean(zenTarget),
    isActive
  );
  const { moreSheetOpen, setMoreSheetOpen, focusSheetOpen, setFocusSheetOpen } =
    androidUiState;

  useAndroidBackHandler({
    dialogConfig,
    closeDialog,
    previewAttachment,
    setPreviewAttachment,
    pendingConflicts,
    setPendingConflicts,
    boardWizardOpen,
    setBoardWizardOpen,
    tonesOpen,
    setTonesOpen,
    syncOpen,
    setSyncOpen,
    cmdOpen,
    setCmdOpen,
    focusSheetOpen,
    setFocusSheetOpen,
    focusCompleteOpen: Boolean(focusCompleteOpen && activeFocusItem),
    onDismissFocusComplete: handleDismissFocusComplete,
    moreSheetOpen,
    setMoreSheetOpen,
    zenTarget,
    attemptCloseZen,
    activeView: prefs.view,
    onReturnToTodos: () =>
      setPrefs(p => ({ ...p, view: 'tasks', tasksMode: 'todos' })),
    onDeferConflicts: deferConflicts,
  });

  useAtlasNavigation(prefs, setPrefs);

  useEffect(() => {
    return atlasBus.on('open-command-palette', detail => {
      if (!detail?.mode || detail.mode === 'action') {
        setCmdOpen(v => !v);
      }
    });
  }, [setCmdOpen]);

  const nativeFocusHandlersRef = useRef({
    activeFocusItem,
    applyItemUpdateWithWip,
    handleCompleteFocus,
    completeFocusTask,
    handleContinueOvertime,
    handleStartFocus,
    stopAllAlarms,
    deviceId: syncState.deviceId,
  });
  nativeFocusHandlersRef.current = {
    activeFocusItem,
    applyItemUpdateWithWip,
    handleCompleteFocus,
    completeFocusTask,
    handleContinueOvertime,
    handleStartFocus,
    stopAllAlarms,
    deviceId: syncState.deviceId,
  };

  const drainPendingNativeActions = useCallback(() => {
    if (!storageHydrated) return;
    const pendingActions = consumePendingAndroidFocusActions();
    if (pendingActions.length === 0) return;
    const h = nativeFocusHandlersRef.current;
    h.stopAllAlarms();
    // Not inside the state updater: React may run that later, after the check
    // below, and the queue is already emptied.
    const cur = activeFocusRef.current;
    const { next, completedAt } = replayPendingNativeFocusActions(
      cur,
      pendingActions,
      h.deviceId
    );
    if (next !== cur) {
      activeFocusRef.current = next;
      setActiveFocus(next);
    }
    if (completedAt !== null) {
      // Pressed while the app was closed, maybe hours ago: that starts no next task.
      window.setTimeout(
        () => nativeFocusHandlersRef.current.handleCompleteFocus(completedAt),
        0
      );
    } else if (
      next?.running &&
      !cur?.running &&
      h.activeFocusItem &&
      h.activeFocusItem.status !== 'inprogress'
    ) {
      h.applyItemUpdateWithWip(next.itemId, { status: 'inprogress' });
    }
  }, [activeFocusRef, setActiveFocus, storageHydrated]);
  drainPendingNativeActionsRef.current = drainPendingNativeActions;

  useLayoutEffect(() => {
    if (!storageHydrated) return;
    drainPendingNativeActions();
  }, [storageHydrated, drainPendingNativeActions]);

  useEffect(() => {
    const onNotifTap = () => {
      setDismissedCompletionKey(null);
    };
    window.addEventListener('tessera:notification-tapped', onNotifTap);
    const win = window as unknown as NativeFocusWindow & {
      __tesseraOnNotificationTap?: () => void;
      TesseraAndroid?: { consumePendingNotificationTap?: () => boolean };
    };
    const dispatchNativeAction = (action: string) => {
      const h = nativeFocusHandlersRef.current;
      h.stopAllAlarms();
      if (action === 'toggle_pause') {
        if (h.activeFocusItem) void h.handleStartFocus(h.activeFocusItem);
      } else if (action === 'continue_ot') {
        const cur = activeFocusRef.current;
        if (cur && cur.running) {
          setActiveFocus(prev =>
            prev
              ? { ...enterOvertime(prev, Date.now()), deviceId: h.deviceId }
              : prev
          );
        } else {
          h.handleContinueOvertime();
        }
      } else if (action === 'complete') {
        h.completeFocusTask();
      }
    };
    win.__tesseraOnNativeFocusAction = dispatchNativeAction;
    win.__tesseraCheckPendingFocusActions = drainPendingNativeActions;
    win.__tesseraOnNotificationTap = () => {
      window.dispatchEvent(new Event('tessera:notification-tapped'));
    };
    if (win.TesseraAndroid?.consumePendingNotificationTap?.()) {
      setDismissedCompletionKey(null);
    }
    return () => {
      window.removeEventListener('tessera:notification-tapped', onNotifTap);
      win.__tesseraOnNativeFocusAction = nativeFocusFallback?.handle;
      win.__tesseraCheckPendingFocusActions = nativeFocusFallback?.drain;
      if (win.__tesseraOnNotificationTap) delete win.__tesseraOnNotificationTap;
    };
  }, [
    activeFocusRef,
    drainPendingNativeActions,
    nativeFocusFallback,
    setActiveFocus,
  ]);

  return androidUiState;
}
