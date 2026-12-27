import { canonicalItemContent, type TesseraSnapshot } from '@tessera/core';

/** A smaller difference can be a slow answer and does no harm. */
const TOLERANCE_MS = 60_000;

/** How far the clock of this device is ahead of Drive's, seen on an answer that just arrived. */
export function clockAheadMs(answer: Response, now = Date.now()): number {
  const ahead = now - Date.parse(answer.headers.get('date') ?? '');
  return Math.abs(ahead) > TOLERANCE_MS ? ahead : 0;
}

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
  const synced = new Map(base?.items.map(item => [item.id, item]));
  const items = local.items.map(item => {
    const before = synced.get(item.id);
    const edited =
      !before || canonicalItemContent(before) !== canonicalItemContent(item);
    const updatedAt = edited ? item.updatedAt - aheadMs : before.updatedAt;
    return { ...item, updatedAt };
  });
  return { ...local, items };
}
