import { canonicalItemContent, type TesseraSnapshot } from '@tessera/core';

/** A smaller difference can be a slow answer and does no harm. */
const TOLERANCE_MS = 60_000;

/** How far the clock of this device is ahead of Drive's, seen on an answer that just arrived. */
export function clockAheadMs(answer: Response, now = Date.now()): number {
  const ahead = now - Date.parse(answer.headers.get('date') ?? '');
  return Math.abs(ahead) > TOLERANCE_MS ? ahead : 0;
}

interface Entry {
  id: string;
  updatedAt?: number;
}

/** The same for two copies of one version, also when one of them was read from Drive. */
const contentOf = (entry: Entry) =>
  JSON.stringify(
    Object.entries(entry)
      .filter(([field, value]) => field !== 'updatedAt' && value != null)
      .sort(([a], [b]) => (a < b ? -1 : 1))
  );

/**
 * When two devices edited the same field, the newest edit wins. Each device stamps its edits with
 * its own clock, so on a device whose clock is wrong they get Drive's time before the comparison.
 * Only the edits since the last sync: the others have it already.
 */
export function inDriveTime(
  local: TesseraSnapshot,
  base: TesseraSnapshot | null | undefined,
  aheadMs: number
): TesseraSnapshot {
  if (!aheadMs) return local;
  const correct = <T extends Entry>(
    list: T[],
    synced: T[] | undefined,
    content: (entry: T) => string
  ) => {
    const known = new Map(synced?.map(entry => [entry.id, entry]));
    return list.map(entry => {
      if (entry.updatedAt === undefined) return entry;
      const before = known.get(entry.id);
      const edited = !before || content(before) !== content(entry);
      const updatedAt = edited ? entry.updatedAt - aheadMs : before.updatedAt;
      return { ...entry, updatedAt };
    });
  };
  return {
    ...local,
    items: correct(local.items, base?.items, canonicalItemContent),
    workspaces: correct(local.workspaces, base?.workspaces, contentOf),
    clusters: correct(local.clusters, base?.clusters, contentOf),
    tethers: correct(local.tethers, base?.tethers, contentOf),
    sessions: correct(local.sessions, base?.sessions, contentOf),
    whiteboards: correct(local.whiteboards, base?.whiteboards, contentOf),
    ...(local.boardTabs && {
      boardTabs: correct(local.boardTabs, base?.boardTabs, contentOf),
    }),
    ...(local.deskTabs && {
      deskTabs: correct(local.deskTabs, base?.deskTabs, contentOf),
    }),
  };
}
