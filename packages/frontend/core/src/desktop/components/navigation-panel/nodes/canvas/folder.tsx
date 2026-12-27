import {
  AnimatedFolderIcon,
  IconButton,
  MenuItem,
  MenuSeparator,
} from '@affine/component';
import { CanvasMoveMenu } from '@affine/core/components/canvas/move-menu';
import {
  NEW_CANVAS_FOLDER_NAME,
  useCanvasActions,
} from '@affine/core/components/hooks/affine/use-canvas-actions';
import { type CanvasFolder, CanvasService } from '@affine/core/modules/canvas';
import { NavigationPanelService } from '@affine/core/modules/navigation-panel';
import { WorkbenchService } from '@affine/core/modules/workbench';
import type { AffineDNDData } from '@affine/core/types/dnd';
import {
  DeleteIcon,
  EdgelessIcon,
  FolderIcon,
  OpenInNewIcon,
  PlusIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useServices } from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { EmptyNodeChildren } from '../../layouts/empty-node-children';
import { NavigationPanelTreeNode } from '../../tree';
import type { NavigationPanelTreeNodeIcon } from '../../tree/node';
import type { NodeOperation } from '../../tree/types';
import { NavigationPanelCanvasNode } from './canvas';
import { useCanvasDrop } from './use-canvas-drop';

const NO_ANCESTORS: CanvasFolder[] = [];

/** Everything directly inside a canvas folder, as sidebar rows. */
export const NavigationPanelCanvasEntries = ({
  folder,
  ancestors = NO_ANCESTORS,
  newFolderId,
  onNewFolderShown,
}: {
  folder: CanvasFolder;
  /** The folders around `folder`, top level first. */
  ancestors?: CanvasFolder[];
  /** A folder that was just created: its row starts in rename mode. */
  newFolderId: string | null;
  /** Its row is there: forget it, or that row asks for a name again later. */
  onNewFolderShown: () => void;
}) => {
  const path = useMemo(() => [...ancestors, folder], [ancestors, folder]);
  return folder.children.map(entry =>
    entry.type === 'folder' ? (
      <NavigationPanelCanvasFolderNode
        key={entry.id}
        folder={entry}
        ancestors={path}
        isNew={entry.id === newFolderId}
        onNewShown={onNewFolderShown}
      />
    ) : (
      <NavigationPanelCanvasNode
        key={entry.docId}
        item={entry}
        ancestors={path}
      />
    )
  );
};

// Outside the component, or the open/close animation would not play.
const CanvasFolderIcon: NavigationPanelTreeNodeIcon = ({
  collapsed,
  className,
  draggedOver,
  treeInstruction,
}) => (
  <AnimatedFolderIcon
    className={className}
    open={
      !collapsed || (!!draggedOver && treeInstruction?.type === 'make-child')
    }
  />
);

const NavigationPanelCanvasFolderNode = ({
  folder,
  ancestors,
  isNew,
  onNewShown,
}: {
  folder: CanvasFolder;
  ancestors: CanvasFolder[];
  isNew: boolean;
  onNewShown: () => void;
}) => {
  const { canvasService, navigationPanelService, workbenchService } =
    useServices({ CanvasService, NavigationPanelService, WorkbenchService });
  const { createCanvas, deleteFolder } = useCanvasActions();
  const [newFolderId, setNewFolderId] = useState<string | null>(null);
  const forgetNewFolder = useCallback(() => setNewFolderId(null), []);

  useEffect(() => {
    if (isNew) onNewShown();
  }, [isNew, onNewShown]);

  // Not nested under the parent's path, so a moved folder stays open.
  const collapsePath = useMemo(() => ['canvases', folder.id], [folder.id]);
  const collapsed = useLiveData(
    navigationPanelService.collapsed$(collapsePath)
  );
  const setCollapsed = useCallback(
    (value: boolean) =>
      navigationPanelService.setCollapsed(collapsePath, value),
    [collapsePath, navigationPanelService]
  );

  const handleNewCanvas = useCallback(() => {
    createCanvas(folder.id);
    setCollapsed(false);
  }, [createCanvas, folder.id, setCollapsed]);

  const handleNewSubfolder = useCallback(() => {
    setNewFolderId(
      canvasService.createFolder(NEW_CANVAS_FOLDER_NAME, folder.id)
    );
    setCollapsed(false);
  }, [canvasService, folder.id, setCollapsed]);

  const handleRename = useCallback(
    (name: string) => canvasService.renameFolder(folder.id, name),
    [canvasService, folder.id]
  );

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
          <MenuItem prefixIcon={<FolderIcon />} onClick={handleNewSubfolder}>
            New subfolder
          </MenuItem>
        ),
      },
      {
        index: 102,
        view: (
          <MenuItem
            prefixIcon={<OpenInNewIcon />}
            onClick={() =>
              workbenchService.workbench.open(`/canvas?folder=${folder.id}`)
            }
          >
            Open folder page
          </MenuItem>
        ),
      },
      {
        index: 103,
        view: BUILD_CONFIG.isAndroid ? null : (
          <MenuItem
            prefixIcon={<OpenInNewIcon />}
            onClick={() =>
              workbenchService.workbench.open(`/canvas?folder=${folder.id}`, {
                at: 'new-tab',
              })
            }
          >
            Open in new tab
          </MenuItem>
        ),
      },
      { index: 150, view: <CanvasMoveMenu folderId={folder.id} /> },
      { index: 9999, view: <MenuSeparator /> },
      {
        index: 10000,
        view: (
          <MenuItem
            type="danger"
            prefixIcon={<DeleteIcon />}
            onClick={() => deleteFolder(folder)}
          >
            Delete
          </MenuItem>
        ),
      },
    ],
    [
      deleteFolder,
      folder,
      handleNewCanvas,
      handleNewSubfolder,
      workbenchService,
    ]
  );

  const dndData = useMemo(
    () =>
      ({
        draggable: {
          entity: { type: 'canvas-folder', id: folder.id },
          from: { at: 'canvas:tree' },
        },
        dropTarget: { at: 'canvas:folder' },
      }) satisfies AffineDNDData,
    [folder.id]
  );
  const drop = useCanvasDrop(folder, ancestors);

  return (
    <NavigationPanelTreeNode
      icon={CanvasFolderIcon}
      name={folder.name}
      collapsed={collapsed}
      setCollapsed={setCollapsed}
      renameable
      defaultRenaming={isNew}
      onRename={handleRename}
      operations={operations}
      explorerIconConfig={{ where: 'folder', id: folder.id }}
      dndData={dndData}
      canDrop={drop.canDrop}
      onDrop={drop.onDrop}
      dropEffect={drop.dropEffect}
      childrenPlaceholder={<EmptyNodeChildren>Empty folder</EmptyNodeChildren>}
      data-testid={`navigation-panel-canvas-folder-${folder.id}`}
    >
      <NavigationPanelCanvasEntries
        folder={folder}
        ancestors={ancestors}
        newFolderId={newFolderId}
        onNewFolderShown={forgetNewFolder}
      />
    </NavigationPanelTreeNode>
  );
};
