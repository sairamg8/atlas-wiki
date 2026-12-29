import type {
  BoardTab,
  ConflictPolicy,
  DeskTab,
  SyncDirectionStats,
  TesseraItem,
  TesseraSnapshot,
} from './types.ts';

export interface TimestampedEntity {
  id: string;
  updatedAt?: number;
  deletedAt?: number | null;
}

export interface SyncConflict {
  itemId: string;
  itemKey: string;
  baseItem: TesseraItem | null;
  localItem: TesseraItem;
  remoteItem: TesseraItem;
}

/** The later edit wins. Break simultaneous edits consistently regardless of which device pulls.
 * A known unchanged copy loses to a one-sided edit, including a restore, whatever the clocks say. */
export function latestEntity<T extends TimestampedEntity>(
  a: T,
  b: T,
  base?: T
): T {
  const delta = (a.updatedAt ?? 0) - (b.updatedAt ?? 0);
  const later = delta < 0 ? b : a;
  if (a === b || (delta && !base)) return later;
  const left = JSON.stringify(a);
  const right = JSON.stringify(b);
  if (left === right) return a;
  if (base) {
    const previous = JSON.stringify(base);
    if (left === previous) return b;
    if (right === previous) return a;
  }
  if (delta) return later;
  if (Boolean(a.deletedAt) !== Boolean(b.deletedAt)) return a.deletedAt ? a : b;
  return left > right ? a : b;
}

/**
 * What both devices changed in one entry, such as its name here and its colour there. A field that
 * both changed comes from the later edit. Deleting is about the whole entry.
 */
export function mergeEntity<T extends TimestampedEntity>(
  a: T,
  b: T,
  base?: T
): T {
  const later = latestEntity(a, b, base);
  const other = later === a ? b : a;
  if (!base || a.deletedAt || b.deletedAt) return later;
  const kept = Object.entries(other).filter(([field, value]) => {
    const was = base[field as keyof T];
    return (
      field !== 'updatedAt' &&
      field !== 'deletedAt' &&
      !fieldEqual(value, was) &&
      fieldEqual(later[field as keyof T], was)
    );
  });
  if (!kept.length) return later;
  // Newer than both: a device without the base compares by time alone.
  const updatedAt = Math.max(a.updatedAt ?? 0, b.updatedAt ?? 0) + 1;
  return { ...later, ...Object.fromEntries(kept), updatedAt };
}

export function mergeByLww<T extends TimestampedEntity>(
  local: T[],
  remote: T[],
  base: T[] = []
): T[] {
  const map = new Map(local.map(item => [item.id, item]));
  const previous = new Map(base.map(item => [item.id, item]));
  for (const item of remote) {
    const existing = map.get(item.id);
    map.set(
      item.id,
      existing ? mergeEntity(existing, item, previous.get(item.id)) : item
    );
  }
  return Array.from(map.values());
}

export function hashStringFnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/** Canonical content fingerprint covering all editable item fields (excluding volatile timestamps). */
export function canonicalItemContent(
  item: TesseraItem | null | undefined
): string {
  if (!item) return 'null';
  return JSON.stringify({
    key: item.key,
    workspaceId: item.workspaceId,
    clusterId: item.clusterId ?? null,
    type: item.type,
    title: item.title,
    body: item.body,
    attribution: item.attribution ?? null,
    items: item.items ?? null,
    sketchDataUrl: item.sketchDataUrl ?? null,
    attachments: (item.attachments ?? []).map(a => ({
      id: a.id,
      name: a.name,
      size: a.size,
      type: a.type,
      blobHash: a.blobHash ?? null,
      source: a.source ?? 'file',
      dataLen: a.dataUrl?.length ?? 0,
      dataHash: a.dataUrl ? hashStringFnv1a(a.dataUrl) : '',
      thumbLen: a.thumbnailDataUrl?.length ?? 0,
      thumbHash: a.thumbnailDataUrl ? hashStringFnv1a(a.thumbnailDataUrl) : '',
    })),
    tags: [...(item.tags ?? [])].sort(),
    vitality: item.vitality,
    status: item.status,
    priority: item.priority,
    estimatedMin: item.estimatedMin,
    dueDate: item.dueDate ?? null,
    dueTime: item.dueTime ?? null,
    alertBeforeMin: item.alertBeforeMin ?? null,
    alertEveryMin: item.alertEveryMin ?? null,
    snoozedUntil: item.snoozedUntil ?? null,
    repeat: item.repeat ?? null,
    repeatDay: item.repeatDay ?? null,
    carriedFromDate: item.carriedFromDate ?? null,
    accent: item.accent,
    x: item.x,
    y: item.y,
    deletedAt: item.deletedAt ?? null,
  });
}

export function fieldEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export const MERGEABLE_FIELDS: Array<keyof TesseraItem> = [
  'key',
  'workspaceId',
  'clusterId',
  'type',
  'title',
  'body',
  'attribution',
  'items',
  'sketchDataUrl',
  'attachments',
  'vitality',
  'status',
  'priority',
  'estimatedMin',
  'dueDate',
  'dueTime',
  'alertBeforeMin',
  'alertEveryMin',
  'snoozedUntil',
  'repeat',
  'repeatDay',
  'carriedFromDate',
  'accent',
  'x',
  'y',
  'deletedAt',
];
