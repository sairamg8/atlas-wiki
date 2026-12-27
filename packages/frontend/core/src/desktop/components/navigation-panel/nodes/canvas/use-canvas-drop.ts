import type { DropTargetDropEvent, DropTargetOptions } from '@affine/component';
import {
  type CanvasEntry,
  type CanvasFolder,
  CanvasService,
} from '@affine/core/modules/canvas';
import type { AffineDNDData } from '@affine/core/types/dnd';
import { useService } from '@toeverything/infra';
import { useMemo } from 'react';

import type {
  NavigationPanelTreeNodeDropEffect,
  NavigationPanelTreeNodeDropEffectData,
} from '../../tree';
import { canvasDropDestination } from './drop-destination';

/**
 * Drop handling for one row of the Canvases tree. Only canvases and canvas
 * folders can be dropped there; docs stay in the docs sections.
 */
export function useCanvasDrop(entry: CanvasEntry, ancestors: CanvasFolder[]) {
  const canvasService = useService(CanvasService);

  return useMemo(() => {
    /** The move this drop makes; null when it is not allowed. */
    const plan = ({
      source,
      treeInstruction,
    }: NavigationPanelTreeNodeDropEffectData): (() => void) | null => {
      const dragged = source.data.entity;
      const to = canvasDropDestination(entry, ancestors, treeInstruction);
      if (!dragged || !to) return null;
      if (dragged.type === 'canvas-folder') {
        return canvasService.canMoveFolder(dragged.id, to.folderId)
          ? () => canvasService.moveFolder(dragged.id, to.folderId, to.position)
          : null;
      }
      return dragged.type === 'doc' && canvasService.isCanvas(dragged.id)
        ? () => canvasService.moveCanvas(dragged.id, to.folderId, to.position)
        : null;
    };

    const canDrop: DropTargetOptions<AffineDNDData>['canDrop'] = args =>
      plan(args) !== null;
    const onDrop = (data: DropTargetDropEvent<AffineDNDData>) => plan(data)?.();
    const dropEffect: NavigationPanelTreeNodeDropEffect = data =>
      plan(data) ? 'move' : undefined;
    return { canDrop, onDrop, dropEffect };
  }, [ancestors, canvasService, entry]);
}
