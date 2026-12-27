import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import {
  includeReferencedWorkspaces,
  workspaceChoices,
  type WorkspaceScope,
} from '../services/workspaceScopes';
import { useTodoViewState } from './useAppState';
import { useTodosAppearance } from './useAppPersistence';
import { useTodosContext } from './useTodosSync';

export interface TodosBaseInput {
  syncAll?: () => Promise<void>;
  directory: readonly WorkspaceScope[];
  dark: boolean;
  isActive: boolean;
}

/**
 * Layer 1 of the Todos screen model (see useTodosModel): sync context, the
 * workspace-aware snapshot setter, view state (open dialogs and editors),
 * appearance, and the notice for a focus finished on another device.
 */
export function useTodosBase({
  syncAll,
  directory,
  dark,
  isActive,
}: TodosBaseInput) {
  const appRootRef = useRef<HTMLDivElement | null>(null);
  const ctx = useTodosContext();
  const {
    snapshot,
    prefs,
    setPrefs,
    storageHydrated,
    snapshotRef,
    toast,
    dismissToast,
    setTodosActive,
    handleSyncNow: syncTodos,
    setRemoteCompletionNotice,
    setSnapshot: updateSnapshot,
  } = ctx;
  useEffect(() => {
    if (!isActive) return;
    setTodosActive(true);
    return () => setTodosActive(false);
  }, [isActive, setTodosActive]);
  const handleSyncNow = syncAll ?? syncTodos;
  const setSnapshot = useCallback<typeof updateSnapshot>(
    action => {
      updateSnapshot(prev => {
        const next = typeof action === 'function' ? action(prev) : action;
        return next === prev
          ? prev
          : includeReferencedWorkspaces(next, directory);
      });
    },
    [directory, updateSnapshot]
  );
  const view = useTodoViewState();
  const { zenTarget } = view;

  // A previous save notice can cover the fields of a newly opened task.
  // Keep actionable notices (Undo) and messages raised inside the editor.
  const previousOpenToken = useRef(zenTarget?.openToken);
  useLayoutEffect(() => {
    const opened =
      zenTarget && zenTarget.openToken !== previousOpenToken.current;
    previousOpenToken.current = zenTarget?.openToken;
    if (opened && toast && !toast.onAction) dismissToast();
  }, [zenTarget, toast, dismissToast]);

  useTodosAppearance(prefs, storageHydrated);
  const displaySnapshot = useMemo(
    () => ({
      ...snapshot,
      workspaces: workspaceChoices(snapshot, directory),
    }),
    [snapshot, directory]
  );
  useEffect(() => {
    const theme = dark ? 'obsidian' : 'warm';
    setPrefs(p => (p.theme === theme ? p : { ...p, theme }));
  }, [dark, setPrefs]);

  const handleRemoteTickerComplete = useCallback(
    (info: { itemId: string; plannedSec: number }) => {
      const target = snapshotRef.current.items.find(
        it => it.id === info.itemId
      );
      setRemoteCompletionNotice({
        itemId: info.itemId,
        itemKey: target?.key ?? 'Task',
        itemTitle: target?.title ?? 'Focus task',
        elapsedMin: Math.max(1, Math.round(info.plannedSec / 60)),
      });
    },
    [snapshotRef]
  );

  // Due alerts are set up before the editor actions exist (layer 3 fills it).
  const openItemRef = useRef<(id: string) => unknown>(() => {});

  return {
    ...ctx,
    ...view,
    isActive,
    appRootRef,
    handleSyncNow,
    setSnapshot,
    displaySnapshot,
    handleRemoteTickerComplete,
    openItemRef,
  };
}

export type TodosBase = ReturnType<typeof useTodosBase>;
