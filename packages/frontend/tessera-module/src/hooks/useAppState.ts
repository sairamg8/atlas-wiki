import {
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { atlasSyncCoordinator } from '@atlas/shared';
import type {
  ActiveFocusState,
  DriveSyncMeta,
  PersistedSyncState,
  SyncConflict,
  TesseraSnapshot,
  ToneSettings,
} from '@tessera/core';
import {
  loadActiveFocus,
  loadActiveFocusUpdatedAt,
  loadDriveMeta,
  loadPendingDeviceAuth,
  loadPreferences,
  loadSnapshot,
  loadSyncState,
} from '../services/storage';
import type { PendingDeviceAuth } from '../services/storage';

export { useTodoViewState } from './useTodoViewState';

export interface ShowToastOptions {
  durationMs?: number;
  queue?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ToastPayload {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const DEFAULT_TONES: ToneSettings = {
  preset: 'chime',
  customName: '',
  customDataUrl: null,
  overtimeNudge15m: false,
};

export function useAppState() {
  const [{ snapshot, syncState }, setData] = useState(() => ({
    snapshot: loadSnapshot(),
    syncState: loadSyncState(),
  }));
  const setRawSnapshot = useCallback(
    (action: SetStateAction<TesseraSnapshot>) => {
      setData(prev => ({
        ...prev,
        snapshot: typeof action === 'function' ? action(prev.snapshot) : action,
      }));
    },
    []
  );
  const setSyncState = useCallback(
    (action: SetStateAction<PersistedSyncState>) => {
      setData(prev => ({
        ...prev,
        syncState:
          typeof action === 'function' ? action(prev.syncState) : action,
      }));
    },
    []
  );
  // React can defer or replay an updater. Commit the edit and its pending
  // sequence in one pure update so batched edits cannot silently skip sync.
  const setSnapshot = useCallback((action: SetStateAction<TesseraSnapshot>) => {
    setData(prev => {
      const next =
        typeof action === 'function' ? action(prev.snapshot) : action;
      if (next === prev.snapshot) return prev;
      return {
        snapshot: next,
        syncState: { ...prev.syncState, localSeq: prev.syncState.localSeq + 1 },
      };
    });
  }, []);
  const [prefs, setPrefs] = useState(() => loadPreferences());
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState | null>(
    () => {
      const loaded = loadActiveFocus();
      if (!loaded) return null;
      const explicitlyDeleted = snapshot.items.some(
        it => it.id === loaded.itemId && Boolean(it.deletedAt)
      );
      return explicitlyDeleted ? null : loaded;
    }
  );
  const [driveMeta, setDriveMeta] = useState<DriveSyncMeta>(() =>
    loadDriveMeta()
  );

  const [syncOpen, setSyncOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [oauthStatusReady, setOauthStatusReady] = useState(false);
  const [isOnline, setIsOnline] = useState(
    () => atlasSyncCoordinator.getTelemetry().reachability.online
  );
  const [localOAuthConfigured, setLocalOAuthConfigured] = useState(false);
  const localOAuthConfiguredRef = useRef(false);
  localOAuthConfiguredRef.current = localOAuthConfigured;
  const [pendingDeviceAuth, setPendingDeviceAuth] =
    useState<PendingDeviceAuth | null>(() => loadPendingDeviceAuth());
  const devicePrompt = pendingDeviceAuth
    ? {
        userCode: pendingDeviceAuth.userCode,
        verificationUrl: pendingDeviceAuth.verificationUrl,
      }
    : null;
  const oauthTokenRef = useRef<{
    accessToken: string;
    expiresAt: number;
  } | null>(null);

  const syncStateRef = useRef(syncState);
  syncStateRef.current = syncState;
  const pendingSync = syncState.localSeq > syncState.lastSyncedSeq;
  const syncInFlightRef = useRef(false);
  const pendingResyncRef = useRef(false);
  const retryTimerRef = useRef<number | null>(null);
  const backoffAttemptRef = useRef(0);
  const lastPullAtRef = useRef(0);
  const [initialFocusTime] = useState(() =>
    loadActiveFocusUpdatedAt(snapshot.activeFocusUpdatedAt ?? 0)
  );
  const activeFocusUpdatedAtRef = useRef(initialFocusTime);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const [pendingConflicts, setPendingConflicts] = useState<SyncConflict[]>([]);

  const [toast, setToast] = useState<ToastPayload | null>(null);

  const waitingToasts = useRef<Array<() => void>>([]);
  const toastTimerRef = useRef<number | null>(null);
  const activeFocusRef = useRef<ActiveFocusState | null>(activeFocus);
  activeFocusRef.current = activeFocus;
  const quotaWarnedRef = useRef(false);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    const next = waitingToasts.current.shift();
    if (next) next();
    else setToast(null);
  }, []);

  const showToast = useCallback(
    (msg: string, opts?: ShowToastOptions) => {
      const display = () => {
        setToast({
          message: msg,
          actionLabel: opts?.actionLabel,
          onAction: opts?.onAction,
        });
        const duration = opts?.durationMs ?? (opts?.actionLabel ? 4000 : 2700);
        toastTimerRef.current = window.setTimeout(dismissToast, duration);
      };
      if (toastTimerRef.current !== null) {
        if (opts?.queue) {
          waitingToasts.current.push(display);
          return;
        }
        window.clearTimeout(toastTimerRef.current);
      }
      display();
    },
    [dismissToast]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  return {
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
    syncOpen,
    setSyncOpen,
    syncing,
    setSyncing,
    syncError,
    setSyncError,
    storageHydrated,
    setStorageHydrated,
    oauthStatusReady,
    setOauthStatusReady,
    isOnline,
    setIsOnline,
    localOAuthConfigured,
    setLocalOAuthConfigured,
    localOAuthConfiguredRef,
    pendingDeviceAuth,
    setPendingDeviceAuth,
    devicePrompt,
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
    toast,
    setToast,
    dismissToast,
    activeFocusRef,
    quotaWarnedRef,
    showToast,
  };
}
