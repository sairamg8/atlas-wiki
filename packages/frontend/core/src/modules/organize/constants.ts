export const OrganizeSupportType = [
  'folder',
  'doc',
  'collection',
  'tag',
] as const;
export type OrganizeSupportTypeUnion = 'folder' | 'doc' | 'collection' | 'tag';

export const isOrganizeSupportType = (
  type: string
): type is OrganizeSupportTypeUnion =>
  OrganizeSupportType.includes(type as OrganizeSupportTypeUnion);

/**
 * Atlas: a deleted folder keeps its subtree. It is re-parented under a
 * `trashed-folder` record whose parent is TRASH_PARENT_ID, so it drops out of
 * the sidebar (which walks from parentId null) but can be restored intact.
 */
export const TRASH_PARENT_ID = 'atlas:trash';
export const TRASHED_FOLDER_TYPE = 'trashed-folder';

/**
 * Atlas: the Canvas section (modules/canvas) keeps its folders in this table
 * too, under one fixed top-level folder. The docs "Folders" tree hides that
 * folder; an app version without the Canvas section shows it as a normal one.
 */
export const CANVAS_ROOT_ID = 'atlas:canvas';

/** What a `trashed-folder` record stores in its `data` field (JSON). */
export interface TrashedFolderData {
  /** Where the folder lived; null = top level. */
  parentId: string | null;
  index: string;
  /** Docs this delete moved to Trash; Restore brings back exactly these. */
  docIds: string[];
  trashedAt: number;
  /** From the Canvas section, so Restore must not move it into Folders. */
  inCanvas?: boolean;
}

export function parseTrashedFolderData(raw: string): TrashedFolderData {
  try {
    const v = JSON.parse(raw) as Partial<TrashedFolderData>;
    return {
      parentId: typeof v.parentId === 'string' ? v.parentId : null,
      index: typeof v.index === 'string' ? v.index : '',
      docIds: Array.isArray(v.docIds)
        ? v.docIds.filter((id): id is string => typeof id === 'string')
        : [],
      trashedAt: typeof v.trashedAt === 'number' ? v.trashedAt : 0,
      inCanvas: v.inCanvas === true,
    };
  } catch {
    return { parentId: null, index: '', docIds: [], trashedAt: 0 };
  }
}
