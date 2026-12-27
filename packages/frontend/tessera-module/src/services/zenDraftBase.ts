import type { Attachment, TesseraItem } from '@tessera/core';

/**
 * The version an unsaved draft started from, as kept in the draft journal: only
 * the fields the draft changed, and only the ids of attachments, because inline
 * photos would double the size of the entry.
 */
export type PackedDraftBase = Partial<Record<keyof TesseraItem, unknown>>;

const ids = (list: Attachment[] | undefined) => (list ?? []).map(a => a.id);

export function packDraftBase(
  draft: TesseraItem,
  base: TesseraItem | null
): PackedDraftBase | undefined {
  if (base?.id !== draft.id) return undefined;
  const packed: PackedDraftBase = {};
  const keys = new Set([...Object.keys(draft), ...Object.keys(base)]);
  for (const key of keys as Set<keyof TesseraItem>) {
    const files = key === 'attachments';
    const was = files ? ids(base.attachments) : base[key];
    const is = files ? ids(draft.attachments) : draft[key];
    if (was !== is && JSON.stringify(was) !== JSON.stringify(is))
      packed[key] = was ?? null;
  }
  return packed;
}

/** A recovered draft and the version it started from; `item` is the stored one. */
export function unpackDraft(
  entry: { draft: TesseraItem; base?: PackedDraftBase },
  item: TesseraItem
): { draft: TesseraItem; base: TesseraItem } {
  const stored = new Map((item.attachments ?? []).map(a => [a.id, a]));
  const draft = structuredClone(entry.draft);
  // Bytes that did not fit into the journal are still in the stored item.
  draft.attachments = draft.attachments?.map(a => ({
    ...a,
    dataUrl: a.dataUrl ?? stored.get(a.id)?.dataUrl ?? null,
    thumbnailDataUrl:
      a.thumbnailDataUrl ?? stored.get(a.id)?.thumbnailDataUrl ?? null,
  }));
  if (!entry.base) {
    // Without a base nobody knows what the user removed, so all entries are kept.
    const base = { ...item, tags: [], items: [], attachments: [] };
    return { draft, base: structuredClone(base) };
  }
  const base = { ...draft, ...entry.base } as TesseraItem;
  const packedFiles = entry.base.attachments;
  if (Array.isArray(packedFiles)) {
    const inDraft = new Map((draft.attachments ?? []).map(a => [a.id, a]));
    // The editor cannot change a file, so the draft or stored copy is the old one.
    base.attachments = (packedFiles as string[]).flatMap(
      id => inDraft.get(id) ?? stored.get(id) ?? []
    );
  }
  return { draft, base: structuredClone(base) };
}

/** The draft without the bytes of its photos, for when storage is full. */
export function withoutInlineFiles(draft: TesseraItem): TesseraItem {
  return {
    ...draft,
    sketchDataUrl: undefined,
    attachments: draft.attachments?.map(a => ({
      ...a,
      dataUrl: undefined,
      thumbnailDataUrl: undefined,
    })),
  };
}
