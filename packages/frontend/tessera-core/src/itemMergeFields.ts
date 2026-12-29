import type { TesseraItem } from './types.ts';
import {
  MERGEABLE_FIELDS,
  canonicalItemContent,
  fieldEqual,
} from './itemBase.ts';

/** Field-level steps of mergeItems3Way (itemMerge3Way.ts) for an item both sides changed. */

/** Takes each field from the side that changed it, such as the text here and the tick there. */
function mergeEntry3Way<T extends { id: string }>(
  base: T | undefined,
  winner: T,
  loser: T
): { entry: T; collided: boolean } {
  if (!base) return { entry: winner, collided: true };
  const entry = { ...winner };
  let collided = false;
  for (const field of Object.keys({ ...winner, ...loser }) as (keyof T)[]) {
    if (
      fieldEqual(loser[field], winner[field]) ||
      fieldEqual(loser[field], base[field])
    )
      continue;
    if (fieldEqual(winner[field], base[field])) entry[field] = loser[field];
    else collided = true;
  }
  return { entry, collided };
}

/** 3-way merge of an id-keyed list (sub-items, attachments); reports a true collision. */
export function mergeById3Way<T extends { id: string }>(
  baseList: T[] | undefined,
  localList: T[] | undefined,
  remoteList: T[] | undefined,
  remoteWins: boolean
): { merged: T[]; collided: boolean } {
  const bMap = new Map((baseList ?? []).map(e => [e.id, e]));
  const lMap = new Map((localList ?? []).map(e => [e.id, e]));
  const rMap = new Map((remoteList ?? []).map(e => [e.id, e]));
  const orderedIds: string[] = [];
  const seen = new Set<string>();
  const primary = remoteWins ? (remoteList ?? []) : (localList ?? []);
  const secondary = remoteWins ? (localList ?? []) : (remoteList ?? []);
  for (const list of [primary, secondary, baseList ?? []]) {
    for (const entry of list) {
      if (!seen.has(entry.id)) {
        seen.add(entry.id);
        orderedIds.push(entry.id);
      }
    }
  }
  const merged: T[] = [];
  let collided = false;
  for (const id of orderedIds) {
    const b = bMap.get(id);
    const l = lMap.get(id);
    const r = rMap.get(id);
    if (!l && !r) continue;
    if (l && !r) {
      if (!b || !fieldEqual(l, b)) merged.push(l);
      continue;
    }
    if (!l && r) {
      if (!b || !fieldEqual(r, b)) merged.push(r);
      continue;
    }
    if (fieldEqual(l, r)) {
      merged.push(remoteWins ? r! : l!);
      continue;
    }
    const lChanged = !b || !fieldEqual(l, b);
    const rChanged = !b || !fieldEqual(r, b);
    if (lChanged && !rChanged) {
      merged.push(l!);
    } else if (!lChanged && rChanged) {
      merged.push(r!);
    } else {
      const both = remoteWins
        ? mergeEntry3Way(b, r!, l!)
        : mergeEntry3Way(b, l!, r!);
      if (both.collided) collided = true;
      merged.push(both.entry);
    }
  }
  return { merged, collided };
}

/** 3-way merge of tags: a tag removed on one device stays removed. */
export function mergeTags3Way(
  b: TesseraItem | null,
  localItem: TesseraItem,
  remoteItem: TesseraItem
): string[] {
  const normTags = (tags: string[] | undefined) =>
    [...new Set(tags ?? [])].sort();
  const baseTags = b ? normTags(b.tags) : [];
  const localTags = normTags(localItem.tags);
  const remoteTags = normTags(remoteItem.tags);
  const unionTags = Array.from(
    new Set([...(localItem.tags ?? []), ...(remoteItem.tags ?? [])])
  );
  let mergedTags = unionTags;
  if (b) {
    const baseSet = new Set(b.tags ?? []);
    const localSet = new Set(localItem.tags ?? []);
    const remoteSet = new Set(remoteItem.tags ?? []);
    const lTagsChanged = !fieldEqual(localTags, baseTags);
    const rTagsChanged = !fieldEqual(remoteTags, baseTags);
    if (lTagsChanged && !rTagsChanged) {
      mergedTags = [...(localItem.tags ?? [])];
    } else if (!lTagsChanged && rTagsChanged) {
      mergedTags = [...(remoteItem.tags ?? [])];
    } else if (lTagsChanged && rTagsChanged) {
      // Delta 3-way merge so a tag removed on one device is not resurrected
      // just because the other device added or removed a different tag.
      const outTags: string[] = [];
      for (const tag of unionTags) {
        const inBase = baseSet.has(tag);
        const inLocal = localSet.has(tag);
        const inRemote = remoteSet.has(tag);
        if (inBase ? inLocal && inRemote : inLocal || inRemote) {
          outTags.push(tag);
        }
      }
      mergedTags = outTags;
    }
  }
  return mergedTags;
}

function isBodyExtension(
  shorter: string | undefined,
  longer: string | undefined
): boolean {
  const s = (shorter ?? '').replace(/\r\n/g, '\n').trim();
  const l = (longer ?? '').replace(/\r\n/g, '\n').trim();
  if (!s || s === l || l.length <= s.length) return false;
  return l.startsWith(s) || l.endsWith(s);
}

/**
 * Take each mergeable field from the side that changed it (into `merged`);
 * body extensions and id lists merge too. Returns whether a field truly
 * collided (both sides changed it differently).
 */
export function mergeFields3Way(
  merged: TesseraItem,
  b: TesseraItem | null,
  localItem: TesseraItem,
  remoteItem: TesseraItem,
  remoteWins: boolean,
  mergedTags: string[]
): boolean {
  let hasTrueCollision = false;
  if (b) {
    for (const field of MERGEABLE_FIELDS) {
      const lChanged = !fieldEqual(localItem[field], b[field]);
      const rChanged = !fieldEqual(remoteItem[field], b[field]);
      if (lChanged && !rChanged) {
        (merged as unknown as Record<string, unknown>)[field] =
          localItem[field];
      } else if (!lChanged && rChanged) {
        (merged as unknown as Record<string, unknown>)[field] =
          remoteItem[field];
      } else if (
        lChanged &&
        rChanged &&
        !fieldEqual(localItem[field], remoteItem[field])
      ) {
        if (
          field === 'body' &&
          isBodyExtension(b.body, localItem.body) &&
          isBodyExtension(localItem.body, remoteItem.body)
        ) {
          merged.body = remoteItem.body;
        } else if (
          field === 'body' &&
          isBodyExtension(b.body, remoteItem.body) &&
          isBodyExtension(remoteItem.body, localItem.body)
        ) {
          merged.body = localItem.body;
        } else if (field === 'items') {
          const sub = mergeById3Way(
            b.items,
            localItem.items,
            remoteItem.items,
            remoteWins
          );
          merged.items = sub.merged;
          if (sub.collided) hasTrueCollision = true;
        } else if (field === 'attachments') {
          const att = mergeById3Way(
            b.attachments,
            localItem.attachments,
            remoteItem.attachments,
            remoteWins
          );
          merged.attachments = att.merged;
          if (att.collided) hasTrueCollision = true;
        } else {
          hasTrueCollision = true;
        }
      }
    }
  } else {
    const lTagNorm = canonicalItemContent({ ...localItem, tags: mergedTags });
    const rTagNorm = canonicalItemContent({
      ...remoteItem,
      tags: mergedTags,
    });
    hasTrueCollision = lTagNorm !== rTagNorm;
  }
  return hasTrueCollision;
}

/**
 * A stale carry-forward roll-over on one side must not reopen or re-date a
 * task the other side completed. Adjusts `merged` and returns the collision
 * flag, re-evaluated without the rolled-over fields.
 */
export function protectCompletedFromRollover(
  merged: TesseraItem,
  b: TesseraItem | null,
  localItem: TesseraItem,
  remoteItem: TesseraItem,
  hasTrueCollision: boolean
): boolean {
  // Prevent a stale local/remote carry-forward rollover from overwriting or date-corrupting a completed task
  const localOnlyRolledOver =
    localItem.status !== 'done' &&
    remoteItem.status === 'done' &&
    Boolean(localItem.carriedFromDate) &&
    (localItem.dueDate ?? '') > (remoteItem.dueDate ?? '') &&
    (!b ||
      (b.status !== 'done' &&
        localItem.status === b.status &&
        (!fieldEqual(localItem.dueDate, b.dueDate) ||
          !fieldEqual(localItem.carriedFromDate, b.carriedFromDate))));
  const remoteOnlyRolledOver =
    remoteItem.status !== 'done' &&
    localItem.status === 'done' &&
    Boolean(remoteItem.carriedFromDate) &&
    (remoteItem.dueDate ?? '') > (localItem.dueDate ?? '') &&
    (!b ||
      (b.status !== 'done' &&
        remoteItem.status === b.status &&
        (!fieldEqual(remoteItem.dueDate, b.dueDate) ||
          !fieldEqual(remoteItem.carriedFromDate, b.carriedFromDate))));
  if (localOnlyRolledOver || remoteOnlyRolledOver) {
    const doneSide = localOnlyRolledOver ? remoteItem : localItem;
    merged.status = 'done';
    merged.dueDate = doneSide.dueDate;
    merged.carriedFromDate = doneSide.carriedFromDate ?? null;
    if (b) {
      hasTrueCollision = MERGEABLE_FIELDS.some(
        field =>
          field !== 'status' &&
          field !== 'dueDate' &&
          field !== 'carriedFromDate' &&
          !fieldEqual(localItem[field], b[field]) &&
          !fieldEqual(remoteItem[field], b[field]) &&
          !fieldEqual(localItem[field], remoteItem[field])
      );
    } else {
      const lNorm = canonicalItemContent({
        ...localItem,
        status: merged.status,
        dueDate: merged.dueDate,
        carriedFromDate: merged.carriedFromDate,
      });
      const rNorm = canonicalItemContent({
        ...remoteItem,
        status: merged.status,
        dueDate: merged.dueDate,
        carriedFromDate: merged.carriedFromDate,
      });
      hasTrueCollision = lNorm !== rNorm;
    }
  } else if (merged.status === 'done' && b) {
    const doneSide =
      remoteItem.status === 'done'
        ? remoteItem
        : localItem.status === 'done'
          ? localItem
          : null;
    const otherSide = doneSide === remoteItem ? localItem : remoteItem;
    if (
      doneSide &&
      otherSide.status !== 'done' &&
      otherSide.carriedFromDate &&
      !doneSide.carriedFromDate
    ) {
      merged.dueDate = doneSide.dueDate;
      merged.carriedFromDate = null;
    }
  }
  return hasTrueCollision;
}
