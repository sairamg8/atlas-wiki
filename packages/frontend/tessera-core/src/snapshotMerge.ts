import type {
  ActiveFocusState,
  BoardTab,
  CardAccent,
  CardType,
  ClusterZone,
  ConflictPolicy,
  DeskTab,
  SyncDirectionStats,
  TaskPriority,
  TesseraItem,
  TesseraSnapshot,
  VitalityState,
  WhiteboardDoc,
} from './types.ts';
import { createBlankSnapshot } from './seed.ts';
import {
  mergeByLww,
  mergeItems3Way,
  type SyncConflict,
  type TimestampedEntity,
} from './itemSync.ts';
import { oneSessionPerFocus } from './itemMergeHelpers.ts';
import { countDirectionalDiffs } from './snapshotDigest.ts';
import { mergeActiveFocus3Way } from './focusMerge.ts';
import { mergeWhiteboardsSafely } from './whiteboardMerge.ts';

export {
  type ExcalidrawElementLike,
  type ExcalidrawSceneLike,
  mergeWhiteboardsSafely,
} from './whiteboardMerge.ts';

export function dedupeTaskKeys(
  items: TesseraItem[],
  whiteboards: WhiteboardDoc[],
  sessions: TesseraSnapshot['sessions'] = []
): {
  items: TesseraItem[];
  whiteboards: WhiteboardDoc[];
  sessions: TesseraSnapshot['sessions'];
} {
  const keyPattern = /^TES-(\d+)$/;
  let maxKeyNum = 0;
  for (const it of items) {
    const m = keyPattern.exec(it.key);
    if (m) maxKeyNum = Math.max(maxKeyNum, Number(m[1]));
  }

  // Deterministic ordering: earliest createdAt keeps the claimed TES-N key
  const ordered = [...items].sort((a, b) => {
    if (Boolean(a.deletedAt) !== Boolean(b.deletedAt))
      return a.deletedAt ? 1 : -1;
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const claimedKeys = new Set<string>();
  const renamedKeyById = new Map<string, string>();
  const renumberedById = new Map<string, TesseraItem>();

  for (const it of ordered) {
    if (!keyPattern.test(it.key)) continue;
    if (!claimedKeys.has(it.key)) {
      claimedKeys.add(it.key);
      continue;
    }
    const nextKey = `TES-${++maxKeyNum}`;
    claimedKeys.add(nextKey);
    renamedKeyById.set(it.id, nextKey);
    renumberedById.set(it.id, {
      ...it,
      key: nextKey,
      updatedAt: (it.updatedAt ?? 0) + 1,
    });
  }

  if (renamedKeyById.size === 0) {
    return { items, whiteboards, sessions };
  }

  return {
    items: items.map(it => renumberedById.get(it.id) ?? it),
    whiteboards: whiteboards.map(wb => {
      if (!wb.taskId) return wb;
      const newKey = renamedKeyById.get(wb.taskId);
      return newKey
        ? { ...wb, taskKey: newKey, updatedAt: (wb.updatedAt ?? 0) + 1 }
        : wb;
    }),
    sessions: sessions.map(s => {
      const newKey = renamedKeyById.get(s.itemId);
      return newKey
        ? { ...s, itemKey: newKey, updatedAt: (s.updatedAt ?? 0) + 1 }
        : s;
    }),
  };
}

/**
 * 3-Way Snapshot Merger checking both Cloud -> Local and Local -> Cloud across all entities.
 */
export function mergeSnapshots3Way(
  base: TesseraSnapshot | null,
  local: TesseraSnapshot,
  remote: TesseraSnapshot,
  policy: ConflictPolicy = 'auto'
): {
  merged: TesseraSnapshot;
  conflicts: SyncConflict[];
  stats: SyncDirectionStats;
} {
  const rawSessions = oneSessionPerFocus(
    mergeByLww(local.sessions, remote.sessions, base?.sessions)
  );
  const {
    items: rawItems,
    conflicts,
    stats,
  } = mergeItems3Way(
    base?.items ?? [],
    local.items,
    remote.items,
    policy,
    rawSessions,
    base?.sessions
  );
  const rawWhiteboards = mergeWhiteboardsSafely(
    local.whiteboards,
    remote.whiteboards,
    base?.whiteboards
  );
  const { items, whiteboards, sessions } = dedupeTaskKeys(
    rawItems,
    rawWhiteboards,
    rawSessions
  );

  countDirectionalDiffs(local.workspaces, remote.workspaces, stats);
  countDirectionalDiffs(local.clusters, remote.clusters, stats);
  countDirectionalDiffs(local.tethers, remote.tethers, stats);
  countDirectionalDiffs(local.whiteboards, remote.whiteboards, stats);
  countDirectionalDiffs(local.sessions, remote.sessions, stats);
  countDirectionalDiffs(local.boardTabs, remote.boardTabs, stats);
  countDirectionalDiffs(local.deskTabs, remote.deskTabs, stats);

  const mergedBoardTabs: BoardTab[] | undefined =
    local.boardTabs || remote.boardTabs
      ? mergeByLww(
          local.boardTabs ?? [],
          remote.boardTabs ?? [],
          base?.boardTabs
        )
      : undefined;
  const mergedDeskTabs: DeskTab[] | undefined =
    local.deskTabs || remote.deskTabs
      ? mergeByLww(local.deskTabs ?? [], remote.deskTabs ?? [], base?.deskTabs)
      : undefined;

  const { activeFocus: mergedFocus, activeFocusUpdatedAt: mergedFocusTs } =
    mergeActiveFocus3Way(base, local, remote, items);

  return {
    merged: {
      schemaVersion: 1,
      workspaces: mergeByLww(
        local.workspaces,
        remote.workspaces,
        base?.workspaces
      ),
      clusters: mergeByLww(local.clusters, remote.clusters, base?.clusters),
      items,
      tethers: mergeByLww(local.tethers, remote.tethers, base?.tethers),
      sessions,
      whiteboards,
      boardTabs: mergedBoardTabs,
      deskTabs: mergedDeskTabs,
      activeFocus: mergedFocus,
      activeFocusUpdatedAt: mergedFocusTs,
      updatedAt: Math.max(local.updatedAt, remote.updatedAt, Date.now()),
    },
    conflicts,
    stats,
  };
}
