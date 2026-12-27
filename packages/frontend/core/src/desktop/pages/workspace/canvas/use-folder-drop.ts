import { type DropTargetOptions, useDropTarget } from '@affine/component';
import { CanvasService } from '@affine/core/modules/canvas';
import type { AffineDNDData } from '@affine/core/types/dnd';
import { useService } from '@toeverything/infra';
import { useCallback } from 'react';

/**
 * Drop target that moves a dragged canvas or canvas folder into a folder.
 * Docs and docs folders are refused; they have folders of their own.
 */
export function useCanvasFolderDrop(folderId: string) {
  const canvasService = useService(CanvasService);

  // Stable, or every render during a drag would register the target again.
  const getOptions = useCallback((): DropTargetOptions<AffineDNDData> => {
    /** The move this drop makes; null when it is not allowed. */
    const plan = ({
      entity,
    }: AffineDNDData['draggable']): (() => void) | null => {
      if (entity?.type === 'canvas-folder') {
        return canvasService.canMoveFolder(entity.id, folderId)
          ? () => canvasService.moveFolder(entity.id, folderId)
          : null;
      }
      return entity?.type === 'doc' && canvasService.isCanvas(entity.id)
        ? () => canvasService.moveCanvas(entity.id, folderId)
        : null;
    };
    return {
      data: { at: 'canvas:folder' },
      canDrop: ({ source }) => plan(source.data) !== null,
      onDrop: ({ source }) => plan(source.data)?.(),
    };
  }, [canvasService, folderId]);

  return useDropTarget<AffineDNDData>(getOptions);
}
