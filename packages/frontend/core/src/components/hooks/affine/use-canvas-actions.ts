import { notify, useConfirmModal } from '@affine/component';
import { AppSidebarService } from '@affine/core/modules/app-sidebar';
import {
  type CanvasFolder,
  canvasIdsIn,
  CanvasService,
} from '@affine/core/modules/canvas';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { useService } from '@toeverything/infra';
import { useCallback } from 'react';

export const NEW_CANVAS_FOLDER_NAME = 'New folder';

export const canvasCountLabel = (count: number) =>
  `${count} ${count === 1 ? 'canvas' : 'canvases'}`;

/** Atlas: actions the Canvas page and the sidebar's Canvases section share. */
export function useCanvasActions() {
  const canvasService = useService(CanvasService);
  const workbench = useService(WorkbenchService).workbench;
  const appSidebar = useService(AppSidebarService).sidebar;
  const { openConfirmModal } = useConfirmModal();

  /** Creates a blank canvas in a folder (null: top level) and opens it. */
  const createCanvas = useCallback(
    (
      folderId: string | null = null,
      options: { at?: 'active' | 'new-tab' | 'tail' } = {}
    ) => {
      appSidebar.setHovering(false);
      const canvas = canvasService.createCanvas({ folderId });
      workbench.openDoc(canvas.id, { at: options.at });
      return canvas.id;
    },
    [appSidebar, canvasService, workbench]
  );

  /** Moves a folder to Trash; asks first when canvases go with it. */
  const deleteFolder = useCallback(
    (folder: CanvasFolder) => {
      const count = canvasIdsIn(folder).length;
      const remove = async () => {
        try {
          await canvasService.trashFolder(folder.id);
        } catch (error) {
          notify.error({
            title: `Could not move folder "${folder.name}" to Trash`,
            message: error instanceof Error ? error.message : String(error),
          });
          return;
        }
        notify.success({
          title: `Moved folder "${folder.name}" to Trash`,
          message:
            count === 0
              ? 'Restore it from Trash.'
              : `It and ${canvasCountLabel(count)} can be restored from Trash.`,
        });
      };
      if (count === 0) {
        remove().catch(console.error);
        return;
      }
      openConfirmModal({
        title: `Delete folder "${folder.name}"?`,
        description: `${canvasCountLabel(count)} in this folder will move to Trash with it. You can restore the folder from Trash, or delete it there for good.`,
        confirmText: 'Delete',
        cancelText: 'Cancel',
        confirmButtonOptions: { variant: 'error' },
        onConfirm: remove,
      });
    },
    [canvasService, openConfirmModal]
  );

  return { createCanvas, deleteFolder };
}
