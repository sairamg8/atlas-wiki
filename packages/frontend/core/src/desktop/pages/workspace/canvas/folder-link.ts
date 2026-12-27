import type { CanvasFolder } from '@affine/core/modules/canvas';
import { CANVAS_ROOT_ID } from '@affine/core/modules/organize';

/** Address of the page that shows one folder; the top level has no query. */
export const canvasFolderLink = (folderId: string) =>
  folderId === CANVAS_ROOT_ID
    ? '/canvas'
    : `/canvas?folder=${encodeURIComponent(folderId)}`;

export const canvasFolderTitle = (folder: CanvasFolder) =>
  folder.id === CANVAS_ROOT_ID ? 'Canvas' : folder.name || 'Untitled folder';
