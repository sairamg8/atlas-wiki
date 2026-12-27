import {
  ALL_WORKSPACES_ID,
  type AppPreferences,
  type TesseraItem,
  type TesseraSnapshot,
} from '@tessera/core';
import type { DriveSyncDependencies } from './driveSyncDeps';

/**
 * Preferences after a merged snapshot arrives: the next task key number, and
 * active workspace, cluster, board tab, desk tab and whiteboard that still
 * exist. Returns `p` itself when nothing changed.
 */
export function reconcilePrefsWithMerged(
  p: AppPreferences,
  merged: TesseraSnapshot,
  allocateNextKeyNum: (items: TesseraItem[], currentNext: number) => number
): AppPreferences {
  const nextKey = allocateNextKeyNum(merged.items, p.nextKeyNum);
  const aliveWorkspaces = merged.workspaces.filter(w => !w.deletedAt);
  const aliveClusters = (merged.clusters ?? []).filter(c => !c.deletedAt);
  const aliveBoardTabs = (merged.boardTabs ?? []).filter(t => !t.deletedAt);
  const aliveDeskTabs = (merged.deskTabs ?? []).filter(t => !t.deletedAt);
  const aliveBoards = (merged.whiteboards ?? []).filter(b => !b.deletedAt);
  const nextWorkspaceId =
    p.activeWorkspaceId === ALL_WORKSPACES_ID ||
    aliveWorkspaces.some(w => w.id === p.activeWorkspaceId) ||
    // Preserve an empty newly created AFFiNE workspace that isn't
    // yet persisted in merged.workspaces.
    (typeof p.activeWorkspaceId === 'string' &&
      p.activeWorkspaceId.length > 0 &&
      !p.activeWorkspaceId.startsWith('ws_') &&
      !merged.workspaces.some(
        w => w.id === p.activeWorkspaceId && Boolean(w.deletedAt)
      ))
      ? p.activeWorkspaceId
      : ALL_WORKSPACES_ID;
  const nextBoardTabId =
    p.activeBoardTabId === 'workflow' ||
    aliveBoardTabs.some(t => t.id === p.activeBoardTabId)
      ? p.activeBoardTabId
      : (aliveBoardTabs[0]?.id ?? 'workflow');
  const nextDeskTabId =
    p.activeDeskTabId === 'desk_all' ||
    aliveDeskTabs.some(t => t.id === p.activeDeskTabId)
      ? p.activeDeskTabId
      : (aliveDeskTabs[0]?.id ?? 'desk_all');
  const nextWbId =
    p.activeWhiteboardId && aliveBoards.some(b => b.id === p.activeWhiteboardId)
      ? p.activeWhiteboardId
      : (aliveBoards[0]?.id ?? null);
  const nextDeskTab = aliveDeskTabs.find(t => t.id === nextDeskTabId);
  const deskTabWasRemoved = nextDeskTabId !== p.activeDeskTabId;
  const nextClusterFilter = deskTabWasRemoved
    ? (nextDeskTab?.clusterId ?? 'all')
    : p.clusterFilter === 'all' ||
        aliveClusters.some(c => c.id === p.clusterFilter)
      ? p.clusterFilter
      : 'all';
  if (
    nextKey === p.nextKeyNum &&
    nextWorkspaceId === p.activeWorkspaceId &&
    nextClusterFilter === p.clusterFilter &&
    nextBoardTabId === p.activeBoardTabId &&
    nextDeskTabId === p.activeDeskTabId &&
    nextWbId === p.activeWhiteboardId
  ) {
    return p;
  }
  return {
    ...p,
    nextKeyNum: nextKey,
    activeWorkspaceId: nextWorkspaceId,
    clusterFilter: nextClusterFilter,
    activeBoardTabId: nextBoardTabId,
    activeDeskTabId: nextDeskTabId,
    activeWhiteboardId: nextWbId,
  };
}

/** Reconcile the app's preferences with a merged snapshot from Drive. */
export function reconcilePrefsFromMerged(
  deps: DriveSyncDependencies,
  merged: TesseraSnapshot
) {
  deps.setPrefs(p =>
    reconcilePrefsWithMerged(p, merged, deps.allocateNextKeyNum)
  );
}
