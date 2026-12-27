import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { atlasBus } from '@atlas/shared';
import { useAppState, DEFAULT_TONES } from './useAppState';
import { useAppPersistence } from './useAppPersistence';
import { useNativeFocusFallback } from './useNativeFocusFallback';
import { useNativeTaskReminders } from './useTaskDueAlerts';
import { useDriveSync } from './useDriveSync';
import { useDriveSyncEffects } from './useDriveSyncEffects';
import { allocateNextKeyNum } from './useItemCreation';
import { useItemUpdate } from './useItemUpdate';
import { useReminderActions } from './useReminderActions';

// One sync owner per app window. Changing workspace or closing Todos must
// leave pending uploads, incoming reminders and the shared snapshot intact.
function useTodosSync() {
  const state = useAppState();
  const {
    snapshot,
    setRawSnapshot,
    syncState,
    setSyncState,
    prefs,
    setPrefs,
    activeFocus,
    setActiveFocus,
    driveMeta,
    setDriveMeta,
    setSyncOpen,
    setSyncing,
    setSyncError,
    storageHydrated,
    setStorageHydrated,
    oauthStatusReady,
    setOauthStatusReady,
    isOnline,
    setIsOnline,
    setLocalOAuthConfigured,
    localOAuthConfiguredRef,
    pendingDeviceAuth,
    oauthTokenRef,
    syncStateRef,
    pendingSync,
    syncInFlightRef,
    pendingResyncRef,
    retryTimerRef,
    backoffAttemptRef,
    lastPullAtRef,
    activeFocusUpdatedAtRef,
    snapshotRef,
    pendingConflicts,
    setPendingConflicts,
    setSnapshot,
    activeFocusRef,
    quotaWarnedRef,
    showToast,
  } = state;
  const { lastSeenFocusSigRef } = useAppPersistence({
    snapshot,
    setRawSnapshot,
    syncState,
    setSyncState,
    prefs,
    setPrefs,
    storageHydrated,
    setStorageHydrated,
    setOauthStatusReady,
    activeFocus,
    setActiveFocus,
    driveMeta,
    setDriveMeta,
    syncStateRef,
    snapshotRef,
    activeFocusUpdatedAtRef,
    setLocalOAuthConfigured,
    oauthTokenRef,
    quotaWarnedRef,
    showToast,
  });

  const toneSettings = prefs.toneSettings ?? DEFAULT_TONES;
  const [remoteCompletionNotice, setRemoteCompletionNotice] = useState<{
    itemId: string;
    itemKey: string;
    itemTitle: string;
    elapsedMin: number;
  } | null>(null);
  const nativeRemindersRef = useNativeTaskReminders(
    snapshot.items,
    storageHydrated,
    toneSettings.preset
  );
  const nativeFocusFallback = useNativeFocusFallback(state);
  // Here and not in the screen: the sidebar shows the focused todo on every page.
  useEffect(() => {
    atlasBus.setTesseraState({
      snapshot,
      activeFocusItemId: activeFocus?.itemId ?? null,
    });
  }, [snapshot, activeFocus?.itemId]);
  const updateItem = useItemUpdate({
    prefs,
    snapshotRef,
    activeFocusRef,
    setActiveFocus,
    setSnapshot,
    showToast,
  });
  useReminderActions({ storageHydrated, snapshotRef, updateItem });
  const driveConnectedRef = useRef(false);
  driveConnectedRef.current = oauthStatusReady && driveMeta.connected;
  // Always merge automatically (field-level 3-way, newest edit wins on a
  // true collision). An old saved "prompt"/"copy" policy is ignored, so
  // sync never stops to ask about a conflict.
  const drivePolicyRef = useRef<'auto'>('auto');
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;
  const accountEmailRef = useRef<string | null>(driveMeta.accountEmail ?? null);
  accountEmailRef.current = driveMeta.accountEmail ?? null;

  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [initialCloudSyncSettled, setInitialCloudSyncSettled] = useState(false);
  const initialCloudPullStartedRef = useRef(false);
  const { runDriveSync, handleSyncNow } = useDriveSync({
    localOAuthConfiguredRef,
    snapshotRef,
    syncStateRef,
    activeFocusRef,
    activeFocusUpdatedAtRef,
    accountEmailRef,
    oauthTokenRef,
    lastSeenFocusSigRef,
    driveConnectedRef,
    drivePolicyRef,
    isOnlineRef,
    syncInFlightRef,
    pendingResyncRef,
    retryTimerRef,
    backoffAttemptRef,
    lastPullAtRef,
    setSyncing,
    setSyncError,
    setLastSyncError,
    setSyncState,
    setPrefs,
    setRawSnapshot,
    setSnapshot,
    setActiveFocus,
    setDriveMeta,
    setPendingConflicts,
    setSyncOpen,
    allocateNextKeyNum,
    toneSettings,
    showToast,
    onRemoteFocusCompleted: setRemoteCompletionNotice,
  });

  useEffect(() => {
    if (!storageHydrated || !oauthStatusReady) return;
    const shouldPullFirst =
      driveMeta.connected && isOnline && atlasBus.isAutoSyncEnabled();
    if (!shouldPullFirst) {
      initialCloudPullStartedRef.current = false;
      setInitialCloudSyncSettled(true);
      return;
    }
    if (initialCloudPullStartedRef.current) return;
    initialCloudPullStartedRef.current = true;
    void runDriveSync({
      silent: true,
      metadataOnlyCheck: true,
      uploadIfClean:
        syncStateRef.current.localSeq > syncStateRef.current.lastSyncedSeq,
    }).finally(() => setInitialCloudSyncSettled(true));
  }, [
    driveMeta.connected,
    isOnline,
    oauthStatusReady,
    runDriveSync,
    storageHydrated,
  ]);

  const [todosActive, setTodosActive] = useState(false);
  const hasWip = useMemo(
    () =>
      snapshot.items.some(it => !it.deletedAt && it.status === 'inprogress'),
    [snapshot.items]
  );
  useDriveSyncEffects({
    storageHydrated,
    pendingSync,
    syncState,
    driveConnected: oauthStatusReady && driveMeta.connected,
    fastPoll: todosActive || Boolean(activeFocus) || hasWip,
    hasPendingDeviceAuth: Boolean(pendingDeviceAuth),
    hasPendingConflicts: pendingConflicts.length > 0,
    isOnline,
    setIsOnline,
    setActiveFocus,
    driveConnectedRef,
    syncStateRef,
    backoffAttemptRef,
    lastPullAtRef,
    retryTimerRef,
    runDriveSync,
  });

  return {
    ...state,
    setTodosActive,
    lastSeenFocusSigRef,
    runDriveSync,
    handleSyncNow,
    driveConnectedRef,
    lastSyncError,
    initialCloudSyncSettled,
    remoteCompletionNotice,
    setRemoteCompletionNotice,
    toneSettings,
    nativeRemindersRef,
    nativeFocusFallback,
  };
}

const TodosContext = createContext<ReturnType<typeof useTodosSync> | null>(
  null
);

export function TodosProvider({ children }: { children: ReactNode }) {
  const value = useTodosSync();
  return createElement(TodosContext.Provider, { value }, children);
}

export function useTodosContext() {
  const value = useContext(TodosContext);
  if (!value) throw new Error('Todos must be inside TodosProvider');
  return value;
}
