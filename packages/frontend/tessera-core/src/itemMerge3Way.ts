import type {
  BoardTab,
  ConflictPolicy,
  DeskTab,
  SyncDirectionStats,
  TesseraItem,
  TesseraSnapshot,
} from './types.ts';
import { aggregateSessions, buildConflictCopy } from './itemMergeHelpers.ts';
import {
  mergeFields3Way,
  mergeTags3Way,
  protectCompletedFromRollover,
} from './itemMergeFields.ts';
export { mergeItemsWithConflicts } from './itemMergeLegacy.ts';
import { type SyncConflict, canonicalItemContent } from './itemBase.ts';
import { settleCarryForward } from './todoCarryForward.ts';

/**
 * 3-Way Item Merger against common ancestor `base`:
 * - Checks both Cloud -> Local and Local -> Cloud directions.
 * - Single-device sequential/rapid edits (`localChanged && !remoteChanged`) or cloud-only edits fast-forward cleanly.
 * - Non-colliding field edits auto-merge both sides.
 * - Under `"auto"` / `"lww"` (default), true collisions resolve automatically by latest `updatedAt` (with union tags).
 * - An automatic carry-forward to Today never beats a delete or a date set by the user.
 * - Under `"prompt"`, true collisions emit `SyncConflict[]` while preserving `local` until resolved.
 */
export function mergeItems3Way(
  base: TesseraItem[],
  local: TesseraItem[],
  remote: TesseraItem[],
  policy: ConflictPolicy = 'auto',
  sessions: TesseraSnapshot['sessions'] = [],
  baseSessions?: TesseraSnapshot['sessions']
): {
  items: TesseraItem[];
  conflicts: SyncConflict[];
  stats: SyncDirectionStats;
} {
  const baseMap = new Map(base.map(i => [i.id, i]));
  const localMap = new Map(local.map(i => [i.id, i]));
  const remoteMap = new Map(remote.map(i => [i.id, i]));
  const allIds = new Set([
    ...baseMap.keys(),
    ...localMap.keys(),
    ...remoteMap.keys(),
  ]);

  const { sessionMinutesByItem, hasTombstonedSessionByItem } =
    aggregateSessions(sessions);
  const baseAliveSessionById = new Map<string, number>();
  for (const s of baseSessions ?? []) {
    if (!s.deletedAt) baseAliveSessionById.set(s.id, s.actualMinutes || 0);
  }
  const newlyTombstonedMinByItem = new Map<string, number>();
  if (baseSessions) {
    for (const s of sessions) {
      if (s.deletedAt && baseAliveSessionById.has(s.id)) {
        newlyTombstonedMinByItem.set(
          s.itemId,
          (newlyTombstonedMinByItem.get(s.itemId) ?? 0) +
            (baseAliveSessionById.get(s.id) ?? 0)
        );
      }
    }
  }

  const out: TesseraItem[] = [];
  const conflicts: SyncConflict[] = [];
  const yieldedAtById = new Map<string, number>();
  const stats: SyncDirectionStats = {
    cloudToLocal: 0,
    localToCloud: 0,
    autoResolved: 0,
  };

  const usedKeys = new Set<string>();
  for (const item of localMap.values()) usedKeys.add(item.key);
  for (const item of remoteMap.values()) usedKeys.add(item.key);
  for (const item of out) usedKeys.add(item.key);

  const appendConflictCopy = (loser: TesseraItem, baseId: string) => {
    const copy = buildConflictCopy(
      loser,
      baseId,
      localMap,
      remoteMap,
      out,
      usedKeys
    );
    if (copy) out.push(copy);
  };

  for (const id of allIds) {
    const b = baseMap.get(id) ?? null;
    const l = localMap.get(id) ?? null;
    const r = remoteMap.get(id) ?? null;

    if (!l && !r) continue;
    if (l && !r) {
      stats.localToCloud += 1;
      const sessionSum = sessionMinutesByItem.get(id) ?? 0;
      const reconciledLogged = Math.max(l.loggedMin || 0, sessionSum);
      out.push(
        reconciledLogged !== l.loggedMin
          ? { ...l, loggedMin: reconciledLogged }
          : l
      );
      continue;
    }
    if (!l && r) {
      stats.cloudToLocal += 1;
      const sessionSum = sessionMinutesByItem.get(id) ?? 0;
      const reconciledLogged = Math.max(r.loggedMin || 0, sessionSum);
      out.push(
        reconciledLogged !== r.loggedMin
          ? { ...r, loggedMin: reconciledLogged }
          : r
      );
      continue;
    }

    // Both local and remote exist
    const bHash = canonicalItemContent(b);
    const bothChanged =
      canonicalItemContent(l) !== bHash && canonicalItemContent(r) !== bHash;
    const settled = bothChanged
      ? settleCarryForward(b, l!, r!)
      : { local: l!, remote: r!, yieldedAt: null };
    const localItem = settled.local;
    const remoteItem = settled.remote;
    if (settled.yieldedAt !== null) yieldedAtById.set(id, settled.yieldedAt);
    const sessionSum = sessionMinutesByItem.get(id) ?? 0;
    const lHash = canonicalItemContent(localItem);
    const rHash = canonicalItemContent(remoteItem);
    const localChanged = !b || lHash !== bHash;
    const remoteChanged = !b || rHash !== bHash;
    const hasTombSession = hasTombstonedSessionByItem.has(id);
    const newlyTombMin = newlyTombstonedMinByItem.get(id) ?? 0;
    const maxLogged = Math.max(
      localItem.loggedMin || 0,
      remoteItem.loggedMin || 0
    );
    const reconciledLogged = hasTombSession
      ? baseSessions
        ? Math.max(sessionSum, maxLogged - newlyTombMin)
        : Math.max(sessionSum, maxLogged)
      : Math.max(maxLogged, sessionSum);

    // Tombstone handling: respect 3-way directionality and prompt/copy policies on Delete vs Edit collisions
    if (localItem.deletedAt || remoteItem.deletedAt) {
      // A timestamp tie must resolve identically whichever device initiates
      // sync. An explicit restore still wins the one-sided checks below.
      const remoteNewer =
        remoteItem.updatedAt > localItem.updatedAt ||
        (remoteItem.updatedAt === localItem.updatedAt &&
          (Boolean(remoteItem.deletedAt) !== Boolean(localItem.deletedAt)
            ? Boolean(remoteItem.deletedAt)
            : rHash > lHash));
      if (localItem.deletedAt && remoteItem.deletedAt) {
        const winner = remoteNewer ? remoteItem : localItem;
        out.push({ ...winner, loggedMin: reconciledLogged });
        continue;
      }
      if (localChanged && !remoteChanged) {
        stats.localToCloud += 1;
        out.push({ ...localItem, loggedMin: reconciledLogged });
        continue;
      }
      if (!localChanged && remoteChanged) {
        stats.cloudToLocal += 1;
        out.push({ ...remoteItem, loggedMin: reconciledLogged });
        continue;
      }
      if (policy === 'prompt') {
        conflicts.push({
          itemId: localItem.id,
          itemKey: localItem.key,
          baseItem: b,
          localItem,
          remoteItem,
        });
        out.push({ ...localItem, loggedMin: reconciledLogged });
        continue;
      }
      const winner = remoteNewer ? remoteItem : localItem;
      const loser = winner === remoteItem ? localItem : remoteItem;
      stats.autoResolved += 1;
      if (remoteNewer) stats.cloudToLocal += 1;
      else stats.localToCloud += 1;
      out.push({ ...winner, loggedMin: reconciledLogged });
      if (policy === 'copy' && winner.deletedAt && !loser.deletedAt) {
        appendConflictCopy(loser, id);
      }
      continue;
    }

    // Identical content
    if (lHash === rHash) {
      const winner =
        remoteItem.updatedAt > localItem.updatedAt ? remoteItem : localItem;
      out.push({ ...winner, loggedMin: reconciledLogged });
      continue;
    }

    // Fast-forward: only local changed since base (Local -> Cloud)
    if (localChanged && !remoteChanged) {
      stats.localToCloud += 1;
      out.push({ ...localItem, loggedMin: reconciledLogged });
      continue;
    }

    // Fast-forward: only remote changed since base (Cloud -> Local)
    if (!localChanged && remoteChanged) {
      stats.cloudToLocal += 1;
      out.push({ ...remoteItem, loggedMin: reconciledLogged });
      continue;
    }

    // Both changed since base (or no base yet): perform field-level 3-way merge
    const mergedTags = mergeTags3Way(b, localItem, remoteItem);
    const remoteWins =
      remoteItem.updatedAt > localItem.updatedAt ||
      (remoteItem.updatedAt === localItem.updatedAt && rHash > lHash);
    const winner = remoteWins ? remoteItem : localItem;
    const merged: TesseraItem = {
      ...winner,
      tags: mergedTags,
      loggedMin: reconciledLogged,
    };

    let hasTrueCollision = mergeFields3Way(
      merged,
      b,
      localItem,
      remoteItem,
      remoteWins,
      mergedTags
    );
    hasTrueCollision = protectCompletedFromRollover(
      merged,
      b,
      localItem,
      remoteItem,
      hasTrueCollision
    );

    if (!hasTrueCollision) {
      stats.autoResolved += 1;
      stats.cloudToLocal += 1;
      stats.localToCloud += 1;
      out.push(merged);
      continue;
    }

    if (policy === 'copy') {
      stats.autoResolved += 1;
      if (remoteWins) stats.cloudToLocal += 1;
      else stats.localToCloud += 1;
      out.push(merged);
      const loser = winner === remoteItem ? localItem : remoteItem;
      appendConflictCopy(loser, id);
      continue;
    }

    if (policy === 'prompt') {
      conflicts.push({
        itemId: localItem.id,
        itemKey: localItem.key,
        baseItem: b,
        localItem,
        // Becomes the next base, so it must match what the cloud holds.
        remoteItem: r!,
      });
      // Preserve localItem safely until resolved
      out.push({ ...localItem, tags: mergedTags, loggedMin: reconciledLogged });
      continue;
    }

    // policy === "auto" | "lww": resolve bidirectional collision automatically via latest updatedAt
    stats.autoResolved += 1;
    if (remoteWins) stats.cloudToLocal += 1;
    else stats.localToCloud += 1;
    out.push(merged);
  }

  const items = out.map(item => {
    const yieldedAt = yieldedAtById.get(item.id);
    return yieldedAt !== undefined && item.updatedAt <= yieldedAt
      ? { ...item, updatedAt: yieldedAt + 1 }
      : item;
  });
  return { items, conflicts, stats };
}
