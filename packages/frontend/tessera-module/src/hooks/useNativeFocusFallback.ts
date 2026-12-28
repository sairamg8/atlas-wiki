import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  createActiveFocus,
  toLocalIsoDate,
  type ActiveFocusState,
  type TesseraItem,
} from '@tessera/core';
import { AudioEngine } from '../services/audio';
import { FOCUS_CHANGED_EVENT, syncFocusAlarm } from '../services/focusRemote';
import {
  loadActiveFocus,
  consumePendingAndroidFocusActions,
  type PendingNativeFocusAction,
} from '../services/storage';
import { replayPendingNativeFocusActions } from './nativeFocusReconcile';
import { upNext, useAutoStartNext } from './useAutoStartNext';
import type { useAppState } from './useAppState';
import { useItemUpdate } from './useItemUpdate';

type AppState = ReturnType<typeof useAppState>;

export interface NativeFocusWindow {
  __tesseraOnNativeFocusAction?: (action: string) => void;
  __tesseraCheckPendingFocusActions?: () => void;
}

/**
 * The buttons of the Android focus notification and of the sidebar while no
 * Todos screen is open, for example on a wiki page. The screen brings its own
 * handlers (useTodosPlatform, useFocusBusToggle).
 */
export function useNativeFocusFallback(state: AppState) {
  const {
    activeFocusRef,
    setActiveFocus,
    prefs,
    showToast,
    snapshotRef,
    storageHydrated,
    syncStateRef,
  } = state;
  const updateItem = useItemUpdate(state);
  const updateItemRef = useRef(updateItem);
  updateItemRef.current = updateItem;
  /** A todo whose timer runs is in progress, also when it was put on hold before. */
  const startItem = useCallback(
    ({ itemId }: ActiveFocusState) => {
      const item = snapshotRef.current.items.find(it => it.id === itemId);
      if (item && !item.deletedAt && item.status !== 'inprogress')
        updateItemRef.current(itemId, { status: 'inprogress' });
    },
    [snapshotRef]
  );
  useEffect(() => {
    if (!storageHydrated) return;
    // toggleFocusFromShell wrote the focus itself.
    const onShellToggle = () => {
      const focus = loadActiveFocus();
      if (focus?.running) startItem(focus);
    };
    window.addEventListener(FOCUS_CHANGED_EVENT, onShellToggle);
    return () => window.removeEventListener(FOCUS_CHANGED_EVENT, onShellToggle);
  }, [startItem, storageHydrated]);

  const startNextRef = useRef<(done: ActiveFocusState) => void>(() => {});
  const startNextTask = useAutoStartNext({
    prefs,
    snapshotRef,
    busy: Boolean(state.activeFocus),
    showToast,
    start: item => {
      const focus = createActiveFocus(
        item,
        Date.now(),
        syncStateRef.current.deviceId
      );
      activeFocusRef.current = focus;
      setActiveFocus(focus);
      startItem(focus);
      syncFocusAlarm(focus);
      AudioEngine.playPop(620, 0.07);
      showToast(`Focusing on ${item.key}: ${item.title}`);
    },
  });
  const startNextTaskRef = useRef(startNextTask);
  startNextTaskRef.current = startNextTask;
  /** For the Todos screen as well: the countdown goes on when the user leaves it. */
  const startNext = useCallback<typeof startNextTask>(
    (next, doneId) => startNextTaskRef.current(next, doneId),
    []
  );
  startNextRef.current = done => {
    const { items, workspaces } = snapshotRef.current;
    // The workspace shown in Todos, or all of them.
    const shown = workspaces.find(
      w => !w.deletedAt && w.id === prefs.activeWorkspaceId
    );
    const inWorkspace = (it: TesseraItem) =>
      !shown || it.workspaceId === shown.id;
    startNextTask(
      upNext(
        items.filter(inWorkspace),
        done.itemId,
        toLocalIsoDate(Date.now())
      )[0],
      done.itemId
    );
  };

  const run = useCallback(
    (actions: PendingNativeFocusAction[], pressedNow = false) => {
      const cur = activeFocusRef.current;
      const { next, completedAt } = replayPendingNativeFocusActions(
        cur,
        actions,
        syncStateRef.current.deviceId
      );
      if (next === cur && completedAt === null) return;
      activeFocusRef.current = next;
      setActiveFocus(next);
      if (next && completedAt !== null) {
        updateItemRef.current(
          next.itemId,
          { status: 'done' },
          undefined,
          completedAt
        );
        activeFocusRef.current = null;
        setActiveFocus(null);
        // A press from when the app was closed is maybe hours old: it starts no next task.
        if (pressedNow) startNextRef.current(next);
      } else if (next?.running && !cur?.running) startItem(next);
      syncFocusAlarm(activeFocusRef.current);
    },
    [activeFocusRef, setActiveFocus, startItem, syncStateRef]
  );
  const drain = useCallback(
    () => run(consumePendingAndroidFocusActions()),
    [run]
  );
  const handle = useCallback(
    (action: string) =>
      // Presses from before, while the app was in the background, come first.
      run(
        [...consumePendingAndroidFocusActions(), { action, atMs: Date.now() }],
        true
      ),
    [run]
  );

  useEffect(() => {
    if (!storageHydrated) return;
    const win = window as unknown as NativeFocusWindow;
    if (!win.__tesseraOnNativeFocusAction) {
      win.__tesseraOnNativeFocusAction = handle;
      win.__tesseraCheckPendingFocusActions = drain;
      drain();
    }
    return () => {
      if (win.__tesseraOnNativeFocusAction !== handle) return;
      delete win.__tesseraOnNativeFocusAction;
      delete win.__tesseraCheckPendingFocusActions;
    };
  }, [drain, handle, storageHydrated]);

  return useMemo(
    () => ({ handle, drain, startNext }),
    [handle, drain, startNext]
  );
}
