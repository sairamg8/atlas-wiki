import type { FocusSession, TesseraItem, TesseraSnapshot } from './types.ts';

/** A focus that was stopped on two devices is one session: the one that ended last. */
export function oneSessionPerFocus(
  sessions: TesseraSnapshot['sessions']
): TesseraSnapshot['sessions'] {
  const last = new Map<string, FocusSession>();
  const focusOf = (s: FocusSession) => `${s.itemId}:${s.startTime}`;
  for (const s of sessions) {
    if (s.deletedAt) continue;
    const other = last.get(focusOf(s));
    const newer =
      other && (s.endTime - other.endTime || (s.id > other.id ? 1 : -1));
    if (!newer || newer > 0) last.set(focusOf(s), s);
  }
  return sessions.map(s => {
    const kept = s.deletedAt ? s : last.get(focusOf(s))!;
    if (kept === s) return s;
    const at = Math.max(s.updatedAt ?? 0, kept.updatedAt ?? 0) + 1;
    return { ...s, deletedAt: at, updatedAt: at };
  });
}

/** Sums non-deleted session minutes per item and records items that have tombstoned sessions. */
export function aggregateSessions(sessions: TesseraSnapshot['sessions']): {
  sessionMinutesByItem: Map<string, number>;
  hasTombstonedSessionByItem: Set<string>;
} {
  const sessionMinutesByItem = new Map<string, number>();
  const hasTombstonedSessionByItem = new Set<string>();
  for (const s of sessions) {
    if (s.deletedAt) {
      hasTombstonedSessionByItem.add(s.itemId);
      continue;
    }
    sessionMinutesByItem.set(
      s.itemId,
      (sessionMinutesByItem.get(s.itemId) ?? 0) + (s.actualMinutes || 0)
    );
  }
  return { sessionMinutesByItem, hasTombstonedSessionByItem };
}

/** Builds a "(Conflict Copy)" of the losing item, or null if a copy with that id already exists. */
export function buildConflictCopy(
  loser: TesseraItem,
  baseId: string,
  localMap: Map<string, TesseraItem>,
  remoteMap: Map<string, TesseraItem>,
  out: TesseraItem[],
  usedKeys?: Set<string>
): TesseraItem | null {
  const copyId = `${baseId}_copy_${loser.updatedAt}`;
  if (localMap.has(copyId) || remoteMap.has(copyId)) return null;
  const keys =
    usedKeys ??
    new Set([
      ...Array.from(localMap.values()).map(i => i.key),
      ...Array.from(remoteMap.values()).map(i => i.key),
      ...out.map(i => i.key),
    ]);
  let copyKey = `${loser.key}-COPY`;
  let suffix = 2;
  while (keys.has(copyKey)) {
    copyKey = `${loser.key}-COPY-${suffix++}`;
  }
  keys.add(copyKey);
  return {
    ...loser,
    id: copyId,
    key: copyKey,
    deletedAt: undefined,
    title: `${loser.title} (Conflict Copy)`,
    tags: Array.from(new Set([...(loser.tags ?? []), 'conflict-copy'])),
  };
}
