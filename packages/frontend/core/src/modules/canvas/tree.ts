import { CANVAS_ROOT_ID } from '../organize/constants';
import { findLoopHead } from '../organize/loops';

/** The part of a `folders` row the canvas tree needs. */
export interface CanvasRow {
  id: string;
  parentId?: string | null;
  type: string;
  data: string;
  index: string;
}

export interface CanvasItem {
  type: 'canvas';
  /** The row that files this canvas; null when no folder holds it. */
  nodeId: string | null;
  docId: string;
}

export interface CanvasFolder {
  type: 'folder';
  /** The folder's row; CANVAS_ROOT_ID for the top level. */
  id: string;
  name: string;
  children: CanvasEntry[];
}

export type CanvasEntry = CanvasItem | CanvasFolder;

export const emptyCanvasTree = (): CanvasFolder => ({
  type: 'folder',
  id: CANVAS_ROOT_ID,
  name: '',
  children: [],
});

export const sortRows = <T extends Pick<CanvasRow, 'id' | 'index'>>(
  rows: T[]
): T[] =>
  [...rows].sort((a, b) =>
    a.index === b.index ? (a.id < b.id ? -1 : 1) : a.index < b.index ? -1 : 1
  );

/**
 * The Canvas section as one tree. Every canvas in `canvasIds` appears exactly
 * once: where its first link puts it, or at the end of the top level when no
 * reachable folder holds it (its folder is gone or in Trash, or the link has
 * not synced yet). Two folders that two devices moved into each other are
 * reachable from nowhere; one of them is shown at the top level when a canvas
 * is inside, so both can be used and moved again. Links to anything else, such as trashed canvases, are left
 * out but stay in the table, so a restored canvas returns to its folder.
 */
export function buildCanvasTree(
  rows: CanvasRow[],
  canvasIds: string[]
): CanvasFolder {
  const childrenOf = new Map<string, CanvasRow[]>();
  for (const row of rows) {
    if (!row.parentId) continue;
    const siblings = childrenOf.get(row.parentId);
    if (siblings) siblings.push(row);
    else childrenOf.set(row.parentId, [row]);
  }

  const unplaced = new Set(canvasIds);
  const visited = new Set<string>([CANVAS_ROOT_ID]);
  const walk = (parentId: string): CanvasEntry[] => {
    const entries: CanvasEntry[] = [];
    for (const row of sortRows(childrenOf.get(parentId) ?? [])) {
      if (row.type === 'folder') {
        if (visited.has(row.id)) continue;
        visited.add(row.id);
        entries.push({
          type: 'folder',
          id: row.id,
          name: row.data,
          children: walk(row.id),
        });
      } else if (row.type === 'doc' && unplaced.delete(row.data)) {
        entries.push({ type: 'canvas', nodeId: row.id, docId: row.data });
      }
    }
    return entries;
  };

  const root = emptyCanvasTree();
  root.children = walk(CANVAS_ROOT_ID);

  const folders = new Map(
    rows.filter(row => row.type === 'folder').map(row => [row.id, row])
  );
  for (const id of folders.keys()) {
    const head = visited.has(id)
      ? null
      : findLoopHead(id, folderId => folders.get(folderId)?.parentId);
    if (!head || visited.has(head)) continue;
    visited.add(head);
    const children = walk(head);
    const name = folders.get(head)?.data ?? '';
    const folder: CanvasFolder = { type: 'folder', id: head, name, children };
    if (canvasIdsIn(folder).length > 0) root.children.push(folder);
  }

  for (const docId of unplaced) {
    root.children.push({ type: 'canvas', nodeId: null, docId });
  }
  return root;
}

/** Folders from the top level down to `folderId`; null when it is not there. */
export function canvasFolderPath(
  root: CanvasFolder,
  folderId: string
): CanvasFolder[] | null {
  if (root.id === folderId) return [root];
  for (const entry of root.children) {
    if (entry.type !== 'folder') continue;
    const path = canvasFolderPath(entry, folderId);
    if (path) return [root, ...path];
  }
  return null;
}

/** The folder that shows a canvas, and its entry there. */
export function findCanvas(
  folder: CanvasFolder,
  docId: string
): { folder: CanvasFolder; item: CanvasItem } | null {
  for (const entry of folder.children) {
    if (entry.type === 'canvas') {
      if (entry.docId === docId) return { folder, item: entry };
    } else {
      const found = findCanvas(entry, docId);
      if (found) return found;
    }
  }
  return null;
}

/** The canvases a folder shows, subfolders included. */
export function canvasIdsIn(folder: CanvasFolder): string[] {
  return folder.children.flatMap(entry =>
    entry.type === 'canvas' ? [entry.docId] : canvasIdsIn(entry)
  );
}
