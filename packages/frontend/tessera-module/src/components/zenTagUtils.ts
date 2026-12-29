import type { ChecklistItem, TesseraItem } from '@tessera/core';

import { createLocalId } from '../services/createLocalId.ts';

export const parseTagTokens = (raw: string): string[] =>
  Array.from(
    new Set(
      raw
        .split(',')
        .map(part => part.trim().replace(/^#+/, '').toLowerCase())
        .filter(Boolean)
    )
  );

/** Up to six most-used tags across live items that the draft does not already have. */
export function suggestTags(
  allItems: TesseraItem[],
  existingTags: string[]
): string[] {
  const existing = new Set(existingTags);
  const counts = new Map<string, number>();
  allItems.forEach(it => {
    if (it.deletedAt) return;
    it.tags.forEach(t => {
      if (!existing.has(t)) counts.set(t, (counts.get(t) ?? 0) + 1);
    });
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => t);
}

/** The subtasks with the typed one added, or `steps` itself when none is typed. */
export function addTypedStep(
  steps: ChecklistItem[],
  typed: string
): ChecklistItem[] {
  const text = typed.trim();
  return text
    ? [...steps, { id: createLocalId('chk'), text, done: false }]
    : steps;
}

/** Folds any typed-but-unsubmitted tags and subtask into the draft and cleans the title before saving. */
export function normalizeZenDraft(
  src: TesseraItem,
  tagInput: string,
  stepInput: string
): TesseraItem {
  const pendingTags = parseTagTokens(tagInput).filter(
    t => !src.tags.includes(t)
  );
  // A subtask with its text deleted is gone, like one that was never typed.
  const items = addTypedStep(
    (src.items ?? []).filter(s => s.text.trim()),
    stepInput
  );
  return {
    ...src,
    tags: pendingTags.length ? [...src.tags, ...pendingTags] : src.tags,
    ...(src.items || items.length ? { items } : {}),
    title:
      src.title.replace(/[\r\n]+/g, ' ').trim() ||
      src.body.trim().slice(0, 48) ||
      'Untitled Note',
    updatedAt: Date.now(),
  };
}
