import type { TesseraItem } from '@tessera/core';

import { withoutInlineFiles, type PackedDraftBase } from './zenDraftBase.ts';

export interface ZenDraftJournalEntry {
  itemId: string;
  isNew: boolean;
  draft: TesseraItem;
  /** What the draft started from; missing in entries of older versions. */
  base?: PackedDraftBase;
  tagInput: string;
  /** A subtask that is typed but not added yet. */
  stepInput?: string;
  updatedAt: number;
}

const ZEN_DRAFT_JOURNAL_KEY = 'tessera_zen_draft_journal_v1';
const MAX_JOURNAL_ENTRIES = 20;

function isValidEntry(value: unknown): value is ZenDraftJournalEntry {
  const p = value as Partial<ZenDraftJournalEntry> | null;
  return Boolean(
    p &&
    typeof p === 'object' &&
    typeof p.itemId === 'string' &&
    typeof p.updatedAt === 'number' &&
    p.draft &&
    typeof p.draft.id === 'string'
  );
}

function readJournalMap(
  storage: Storage
): Record<string, ZenDraftJournalEntry> {
  try {
    const raw = storage.getItem(ZEN_DRAFT_JOURNAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    // Backwards compatibility with legacy single-entry format.
    if (isValidEntry(parsed)) {
      return {
        [parsed.itemId]: {
          itemId: parsed.itemId,
          isNew: Boolean(parsed.isNew),
          draft: parsed.draft,
          tagInput: typeof parsed.tagInput === 'string' ? parsed.tagInput : '',
          updatedAt: parsed.updatedAt,
        },
      };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return {};
    const map: Record<string, ZenDraftJournalEntry> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (isValidEntry(val)) {
        map[key] = {
          itemId: val.itemId,
          isNew: Boolean(val.isNew),
          draft: val.draft,
          base: val.base && typeof val.base === 'object' ? val.base : undefined,
          tagInput: typeof val.tagInput === 'string' ? val.tagInput : '',
          stepInput: typeof val.stepInput === 'string' ? val.stepInput : '',
          updatedAt: val.updatedAt,
        };
      }
    }
    return map;
  } catch {
    return {};
  }
}

function writeJournalMap(
  storage: Storage,
  map: Record<string, ZenDraftJournalEntry>
): void {
  const entries = Object.values(map)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_JOURNAL_ENTRIES);
  if (entries.length === 0) {
    storage.removeItem(ZEN_DRAFT_JOURNAL_KEY);
    return;
  }
  const trimmed: Record<string, ZenDraftJournalEntry> = {};
  for (const e of entries) trimmed[e.itemId] = e;
  storage.setItem(ZEN_DRAFT_JOURNAL_KEY, JSON.stringify(trimmed));
}

function resolveStorage(explicit?: Storage | null): Storage | null {
  if (explicit !== undefined) return explicit;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function saveZenDraftJournal(
  entry: ZenDraftJournalEntry,
  explicitStorage?: Storage | null
): void {
  const storage = resolveStorage(explicitStorage);
  if (!storage) return;
  try {
    const map = readJournalMap(storage);
    map[entry.itemId] = entry;
    try {
      writeJournalMap(storage, map);
    } catch {
      // Storage is full. Inline photos take the most space; the text matters more.
      for (const [id, kept] of Object.entries(map))
        map[id] = { ...kept, draft: withoutInlineFiles(kept.draft) };
      writeJournalMap(storage, map);
    }
  } catch {
    // Ignore storage quota or serialization errors; caller still holds in-memory draft.
  }
}

export function loadZenDraftJournal(
  explicitStorage?: Storage | null,
  itemId?: string
): ZenDraftJournalEntry | null {
  const storage = resolveStorage(explicitStorage);
  if (!storage) return null;
  const map = readJournalMap(storage);
  if (itemId) return map[itemId] ?? null;
  const latest = Object.values(map).sort(
    (a, b) => b.updatedAt - a.updatedAt
  )[0];
  return latest ?? null;
}

export function clearZenDraftJournal(
  itemId?: string,
  explicitStorage?: Storage | null
): void {
  const storage = resolveStorage(explicitStorage);
  if (!storage) return;
  try {
    if (itemId) {
      const map = readJournalMap(storage);
      if (!(itemId in map)) return;
      delete map[itemId];
      writeJournalMap(storage, map);
      return;
    }
    storage.removeItem(ZEN_DRAFT_JOURNAL_KEY);
  } catch {
    // Ignore storage removal errors.
  }
}
