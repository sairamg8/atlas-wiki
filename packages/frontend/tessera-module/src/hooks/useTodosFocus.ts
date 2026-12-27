import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppShortcuts } from './useAppShortcuts';
import { snoozeTodo } from '../services/taskReminders';
import { useBreakTimer } from './useBreakTimer';
import { useFocusTicker } from './useFocusTicker';
import { useTaskDueAlerts } from './useTaskDueAlerts';
import type { TodosBase } from './useTodosBase';
import { useWorkspaceData } from './useWorkspaceData';

/**
 * Layer 2 of the Todos screen model: due alerts, the focus ticker and its
 * completion dialog, deferred sync conflicts, keyboard shortcuts, the
 * workspace item views and the break timer.
 */
export function useTodosFocus(b: TodosBase) {
  const {
    isActive,
    appRootRef,
    nativeRemindersRef,
    storageHydrated,
    snapshot,
    displaySnapshot,
    setSnapshot,
    prefs,
    setPrefs,
    toneSettings,
    showToast,
    openItemRef,
    activeFocus,
    setActiveFocus,
    activeFocusRef,
    syncState,
    handleRemoteTickerComplete,
    pendingConflicts,
    setPendingConflicts,
    zenDirtyRef,
    zenTarget,
    setZenTarget,
    setSaveSignal,
    setCmdOpen,
    setSyncOpen,
    setTonesOpen,
    setBoardWizardOpen,
    setPreviewAttachment,
    dialogConfig,
    closeDialog,
    askDialog,
    cmdOpen,
    syncOpen,
    tonesOpen,
    boardWizardOpen,
    previewAttachment,
    devicePrompt,
  } = b;

  const drainPendingNativeActionsRef = useRef<() => void>(() => {});
  useTaskDueAlerts({
    nativeRemindersRef,
    storageHydrated,
    items: snapshot.items,
    soundEnabled: true,
    toneSettings,
    onShowToast: showToast,
    onSelectItem: id => void openItemRef.current(id),
    onSnooze: id => setSnapshot(prev => snoozeTodo(prev, id, Date.now())),
  });

  const { alarmState, stopAllAlarms } = useFocusTicker(
    activeFocus,
    setActiveFocus,
    toneSettings,
    showToast,
    activeFocusRef,
    syncState.deviceId,
    handleRemoteTickerComplete,
    () => drainPendingNativeActionsRef.current()
  );

  const [dismissedCompletionKey, setDismissedCompletionKey] = useState<
    string | null
  >(null);
  const isRemoteOwnedFocus = Boolean(
    activeFocus?.deviceId && activeFocus.deviceId !== syncState.deviceId
  );
  const completionKey =
    activeFocus &&
    !activeFocus.running &&
    activeFocus.completedSoundPlayed &&
    activeFocus.remainingSec === 0 &&
    !activeFocus.isOvertime
      ? `${activeFocus.itemId}:${activeFocus.plannedSec}`
      : null;

  useEffect(() => {
    if (!completionKey) {
      setDismissedCompletionKey(null);
    }
  }, [completionKey]);

  const focusCompleteOpen = Boolean(
    completionKey &&
    !isRemoteOwnedFocus &&
    dismissedCompletionKey !== completionKey
  );
  const handleDismissFocusComplete = useCallback(() => {
    stopAllAlarms();
    if (completionKey) setDismissedCompletionKey(completionKey);
  }, [completionKey, stopAllAlarms]);

  const [conflictsDeferred, setConflictsDeferred] = useState(false);
  const deferConflicts = useCallback(() => setConflictsDeferred(true), []);
  const reopenConflicts = useCallback(() => setConflictsDeferred(false), []);
  useEffect(() => {
    if (pendingConflicts.length === 0) setConflictsDeferred(false);
  }, [pendingConflicts.length]);

  const attemptCloseZen = useAppShortcuts({
    isActive,
    appRootRef,
    zenDirtyRef,
    zenTarget,
    setZenTarget,
    setSaveSignal,
    setCmdOpen,
    setSyncOpen,
    setTonesOpen,
    setBoardWizardOpen,
    setPendingConflicts,
    setPreviewAttachment,
    setPrefs,
    dialogConfig,
    closeDialog,
    askDialog,
    cmdOpen,
    syncOpen,
    tonesOpen,
    boardWizardOpen,
    hasConflicts: pendingConflicts.length > 0 && !conflictsDeferred,
    hasPreviewAttachment: Boolean(previewAttachment),
    focusCompleteOpen,
    deviceAuthLocked: Boolean(devicePrompt),
    onDismissFocusComplete: handleDismissFocusComplete,
    onDeferConflicts: deferConflicts,
  });

  // The stored snapshot does not list a workspace before it holds something.
  const workspaceData = useWorkspaceData(displaySnapshot, prefs);
  const breakTimer = useBreakTimer(activeFocus, toneSettings, showToast);

  return {
    drainPendingNativeActionsRef,
    alarmState,
    stopAllAlarms,
    setDismissedCompletionKey,
    focusCompleteOpen,
    handleDismissFocusComplete,
    conflictsDeferred,
    deferConflicts,
    reopenConflicts,
    attemptCloseZen,
    ...workspaceData,
    ...breakTimer,
  };
}

export type TodosFocus = ReturnType<typeof useTodosFocus>;
