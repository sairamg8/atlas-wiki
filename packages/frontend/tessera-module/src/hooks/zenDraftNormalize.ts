import type { TesseraItem } from '@tessera/core';
import {
  chosenDate,
  mergeById3Way,
  mergeTags3Way,
  sanitizeDueDate,
  settleCarryForward,
} from '@tessera/core';
import type { ItemDraftInput } from './useItemCreation';

/** Pure draft shaping for useZenDraftActions. */

export function toDraftInput(
  item: TesseraItem,
  title: string,
  todayIso: string
): ItemDraftInput {
  const safeDueDate =
    item.dueDate === null || item.dueDate === undefined
      ? null
      : (sanitizeDueDate(item.dueDate, { minIso: todayIso }) ?? todayIso);
  // A repeating todo carried from Monday to Wednesday still repeats on Mondays.
  const chosen = item.repeat ? chosenDate(item) : null;
  return {
    title,
    body: item.body,
    type: item.type,
    status: item.status,
    vitality: item.vitality,
    priority: item.priority,
    estimatedMin: item.estimatedMin,
    workspaceId: item.workspaceId,
    clusterId: item.clusterId,
    tags: [...item.tags],
    items: item.items ? structuredClone(item.items) : undefined,
    attachments: item.attachments
      ? structuredClone(item.attachments)
      : undefined,
    attribution: item.attribution,
    sketchDataUrl: item.sketchDataUrl,
    dueDate: safeDueDate,
    dueTime: item.dueTime,
    // Null means "No alert" only next to a time.
    alertBeforeMin: item.dueTime ? item.alertBeforeMin : undefined,
    alertEveryMin: item.alertEveryMin,
    repeat: item.repeat,
    repeatDay: item.repeatDay,
    carriedFromDate:
      chosen && safeDueDate && chosen < safeDueDate ? chosen : null,
    accent: item.accent,
  };
}

/**
 * The item to save: the draft's changed fields (vs `base`) over the latest
 * stored copy, lists merged entry by entry with what synced in meanwhile, with a safe title, estimate and due date. A new task never
 * starts in the past; an edited past due date moves to today unless done.
 */
export function normalizeSavedDraft(
  draft: TesseraItem,
  latest: TesseraItem | null | undefined,
  isNew: boolean,
  base: TesseraItem | null,
  now: number,
  todayIso: string
): TesseraItem {
  const draftChanges = isNew
    ? draft
    : Object.fromEntries(
        (Object.keys(draft) as Array<keyof TesseraItem>)
          .filter(
            key =>
              !base || JSON.stringify(draft[key]) !== JSON.stringify(base[key])
          )
          .map(key => [key, draft[key]])
      );
  const merged = { ...(latest ?? {}), ...draftChanges } as TesseraItem;
  if (base && latest) {
    if ('tags' in draftChanges) {
      merged.tags = mergeTags3Way(base, draft, latest);
    }
    if ('items' in draftChanges) {
      // Completed elsewhere meanwhile: ticks for the old date do not count for the next one.
      merged.items = mergeById3Way(
        base.items,
        settleCarryForward(base, draft, latest).local.items,
        latest.items,
        false
      ).merged;
    }
    if ('attachments' in draftChanges) {
      merged.attachments = mergeById3Way(
        base.attachments,
        draft.attachments,
        latest.attachments,
        false
      ).merged;
    }
  }
  const safeTitle = merged.title.trim() || 'Untitled';
  const safeEst =
    typeof merged.estimatedMin === 'number' &&
    Number.isFinite(merged.estimatedMin) &&
    merged.estimatedMin > 0
      ? Math.min(480, Math.max(1, Math.round(merged.estimatedMin)))
      : 25;
  let safeDueDate = merged.dueDate ?? null;
  let safeCarriedFrom = merged.carriedFromDate ?? null;
  if (isNew) {
    safeDueDate =
      safeDueDate === null
        ? null
        : (sanitizeDueDate(safeDueDate, { minIso: todayIso }) ?? todayIso);
    if (!merged.repeat || safeDueDate !== todayIso) safeCarriedFrom = null;
  } else if (draftChanges.dueDate !== undefined) {
    const sanitized = sanitizeDueDate(safeDueDate);
    if (sanitized === null) {
      safeDueDate = null;
      safeCarriedFrom = null;
    } else if (merged.status !== 'done' && sanitized < todayIso) {
      safeDueDate = todayIso;
      safeCarriedFrom = null;
    } else {
      safeDueDate = sanitized;
      if (sanitized >= todayIso) safeCarriedFrom = null;
    }
  }
  return {
    ...merged,
    title: safeTitle,
    estimatedMin: safeEst,
    dueDate: safeDueDate,
    carriedFromDate: safeCarriedFrom,
    updatedAt: now,
  } as TesseraItem;
}
