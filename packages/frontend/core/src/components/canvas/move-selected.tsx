import { Menu } from '@affine/component';
import { CanvasService } from '@affine/core/modules/canvas';
import { MoveToIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useContext } from 'react';

import { DocExplorerContext } from '../explorer/context';
import { FloatingToolbar } from '../page-list/components/floating-toolbar';
import { CanvasDestinations, listFolders } from './move-menu';

/**
 * Atlas: "Move to folder" for the canvases selected in `folderId`. Renders
 * nothing without a selection or when there is no other folder to move to.
 */
export const CanvasMoveSelected = ({ folderId }: { folderId: string }) => {
  const canvasService = useService(CanvasService);
  const destinations = listFolders(useLiveData(canvasService.tree$));
  const { selectMode$, selectedDocIds$ } = useContext(DocExplorerContext);
  const docIds = useLiveData(selectedDocIds$);
  if (docIds.length === 0 || destinations.length < 2) return null;

  const move = (target: string) => {
    canvasService.moveCanvases(docIds, target);
    selectMode$?.next(false);
    selectedDocIds$.next([]);
  };

  return (
    <Menu
      items={
        <CanvasDestinations
          destinations={destinations}
          current={folderId}
          onMove={move}
        />
      }
      contentOptions={{
        style: { maxHeight: 320, overflowY: 'auto' },
        // The list drops the selection on Escape; here it only closes the menu.
        onEscapeKeyDown: e => e.stopPropagation(),
      }}
    >
      <FloatingToolbar.Button
        icon={<MoveToIcon />}
        aria-label="Move to folder"
        data-testid="list-toolbar-move"
      />
    </Menu>
  );
};
