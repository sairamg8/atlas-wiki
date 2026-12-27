import { IconButton, MenuItem } from '@affine/component';
import {
  NEW_CANVAS_FOLDER_NAME,
  useCanvasActions,
} from '@affine/core/components/hooks/affine/use-canvas-actions';
import { type CanvasFolder, CanvasService } from '@affine/core/modules/canvas';
import { NavigationPanelService } from '@affine/core/modules/navigation-panel';
import { EdgelessIcon, FolderIcon, PlusIcon } from '@blocksuite/icons/rc';
import { useLiveData, useServices } from '@toeverything/infra';
import { useCallback, useMemo, useState } from 'react';

import { EmptyNodeChildren } from '../../layouts/empty-node-children';
import { NavigationPanelTreeNode } from '../../tree';
import type { NodeOperation } from '../../tree/types';
import { NavigationPanelCanvasEntries } from './folder';
import { useCanvasDrop } from './use-canvas-drop';

const PATH = ['canvases'];
const NO_ANCESTORS: CanvasFolder[] = [];

const CanvasesIcon = ({ className }: { className?: string }) => (
  <EdgelessIcon className={className} />
);

/** Atlas: the "Canvases" row in Organize, with all canvases and their folders. */
export const NavigationPanelCanvasesNode = () => {
  const { canvasService, navigationPanelService } = useServices({
    CanvasService,
    NavigationPanelService,
  });
  const { createCanvas } = useCanvasActions();
  const tree = useLiveData(canvasService.tree$);
  const collapsed = useLiveData(navigationPanelService.collapsed$(PATH));
  const setCollapsed = useCallback(
    (value: boolean) => navigationPanelService.setCollapsed(PATH, value),
    [navigationPanelService]
  );
  const [newFolderId, setNewFolderId] = useState<string | null>(null);
  const forgetNewFolder = useCallback(() => setNewFolderId(null), []);

  const handleNewCanvas = useCallback(() => {
    createCanvas();
    setCollapsed(false);
  }, [createCanvas, setCollapsed]);

  const handleNewFolder = useCallback(() => {
    setNewFolderId(canvasService.createFolder(NEW_CANVAS_FOLDER_NAME));
    setCollapsed(false);
  }, [canvasService, setCollapsed]);

  const operations = useMemo<NodeOperation[]>(
    () => [
      {
        index: 0,
        inline: true,
        view: (
          <IconButton size="16" onClick={handleNewCanvas} tooltip="New canvas">
            <PlusIcon />
          </IconButton>
        ),
      },
      {
        index: 100,
        view: (
          <MenuItem prefixIcon={<EdgelessIcon />} onClick={handleNewCanvas}>
            New canvas
          </MenuItem>
        ),
      },
      {
        index: 101,
        view: (
          <MenuItem prefixIcon={<FolderIcon />} onClick={handleNewFolder}>
            New folder
          </MenuItem>
        ),
      },
    ],
    [handleNewCanvas, handleNewFolder]
  );

  const drop = useCanvasDrop(tree, NO_ANCESTORS);

  return (
    <NavigationPanelTreeNode
      icon={CanvasesIcon}
      name="Canvases"
      collapsed={collapsed}
      setCollapsed={setCollapsed}
      reorderable={false}
      operations={operations}
      canDrop={drop.canDrop}
      onDrop={drop.onDrop}
      dropEffect={drop.dropEffect}
      childrenPlaceholder={<EmptyNodeChildren>No canvases</EmptyNodeChildren>}
      data-testid="navigation-panel-canvases"
    >
      <NavigationPanelCanvasEntries
        folder={tree}
        newFolderId={newFolderId}
        onNewFolderShown={forgetNewFolder}
      />
    </NavigationPanelTreeNode>
  );
};
