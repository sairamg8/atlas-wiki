import type { DropTargetTreeInstruction } from '@affine/component';
import type {
  CanvasEntry,
  CanvasFolder,
  CanvasPosition,
} from '@affine/core/modules/canvas';

export interface CanvasDestination {
  folderId: string;
  position: CanvasPosition;
}

/**
 * Where a drop on one row of the Canvases tree puts the dragged item, or null
 * when that spot takes nothing. `ancestors` are the row's folders, top level
 * first; the row of the top level itself has none.
 */
export function canvasDropDestination(
  entry: CanvasEntry,
  ancestors: CanvasFolder[],
  instruction: DropTargetTreeInstruction | null
): CanvasDestination | null {
  switch (instruction?.type) {
    case 'make-child':
      return entry.type === 'folder'
        ? { folderId: entry.id, position: { at: 'before' } }
        : null;

    case 'reorder-above':
    case 'reorder-below': {
      const parent = ancestors.at(-1);
      if (!parent) return null;
      const nodeId = entry.type === 'folder' ? entry.id : entry.nodeId;
      // A canvas no folder holds has no row to sit next to. Those are listed
      // last, so the closest place is the end of the filed items.
      const at =
        instruction.type === 'reorder-above' && nodeId ? 'before' : 'after';
      return { folderId: parent.id, position: { at, nodeId } };
    }

    case 'reparent': {
      // Dragged out to the left: below the folder around this row, as many
      // levels up as asked. Counted from the row, because the tree can start
      // deeper: in the sidebar it sits under the "Canvases" row.
      const up = instruction.currentLevel - instruction.desiredLevel;
      const folder = ancestors.at(-1 - up);
      const above = ancestors.at(-up);
      return folder && above
        ? { folderId: folder.id, position: { at: 'after', nodeId: above.id } }
        : null;
    }

    default:
      return null;
  }
}
