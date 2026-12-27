import { notify, useConfirmModal } from '@affine/component';
import { CanvasService } from '@affine/core/modules/canvas';
import { DocsService } from '@affine/core/modules/doc';
import type { FolderNode } from '@affine/core/modules/organize';
import { track } from '@affine/track';
import { useService } from '@toeverything/infra';
import { useCallback } from 'react';

/**
 * Atlas: deleting a folder moves the folder itself, with its subfolders and
 * every doc inside, to Trash. Trash shows it as one expandable folder;
 * Restore puts it back where it was and takes its docs out of Trash.
 * (AFFiNE dropped the folder records and left the docs in "All docs".)
 * Canvases stay: the Canvas section shows them, not this folder. Only an app
 * version that does not know canvases can link one here.
 */
export function useDeleteFolder(node: FolderNode, name: string) {
  const docsService = useService(DocsService);
  const canvasService = useService(CanvasService);
  const { openConfirmModal } = useConfirmModal();

  return useCallback(() => {
    const docIds = node
      .docIdsInside()
      .filter(
        id =>
          docsService.list.doc$(id).value?.trash$.value === false &&
          !canvasService.isCanvas(id)
      );
    const remove = async () => {
      // Trash the docs first: if that fails the folder stays, nothing is lost.
      await Promise.all(
        docIds.map(id =>
          Promise.resolve(docsService.list.doc$(id).value?.moveToTrash())
        )
      );
      node.moveToTrash(docIds);
      track.$.navigationPanel.organize.deleteOrganizeItem({ type: 'folder' });
      notify.success({
        title: `Moved folder "${name}" to Trash`,
        message:
          docIds.length === 0
            ? 'Restore it from Trash.'
            : `It and ${docIds.length} doc${docIds.length === 1 ? '' : 's'} can be restored from Trash.`,
      });
    };
    if (docIds.length === 0) {
      remove().catch(console.error);
      return;
    }
    openConfirmModal({
      title: `Delete folder "${name}"?`,
      description: `${docIds.length} doc${docIds.length === 1 ? '' : 's'} in this folder will move to Trash with it. You can restore the folder from Trash, or delete it there for good.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      confirmButtonOptions: { variant: 'error' },
      onConfirm: remove,
    });
  }, [canvasService, docsService, name, node, openConfirmModal]);
}
