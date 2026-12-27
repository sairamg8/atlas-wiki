import {
  AnimatedFolderIcon,
  ContextMenu,
  type DraggableOptions,
  DragHandle,
  IconButton,
  IconRenderer,
  Menu,
  MenuItem,
  MenuSeparator,
  useDraggable,
} from '@affine/component';
import { CanvasMoveMenu } from '@affine/core/components/canvas/move-menu';
import type { DocListItemView } from '@affine/core/components/explorer/docs-view/doc-list-item';
import * as docStyles from '@affine/core/components/explorer/docs-view/doc-list-item.css';
import {
  canvasCountLabel,
  useCanvasActions,
} from '@affine/core/components/hooks/affine/use-canvas-actions';
import { type CanvasFolder, canvasIdsIn } from '@affine/core/modules/canvas';
import { ExplorerIconService } from '@affine/core/modules/explorer-icon/services/explorer-icon';
import {
  WorkbenchLink,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import type { AffineDNDData } from '@affine/core/types/dnd';
import { inferOpenMode } from '@affine/core/utils';
import {
  DeleteIcon,
  EdgelessIcon,
  EditIcon,
  FolderIcon,
  MoreVerticalIcon,
  OpenInNewIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import clsx from 'clsx';
import { useCallback, useMemo } from 'react';

import * as styles from './folder-item.css';
import { canvasFolderLink, canvasFolderTitle } from './folder-link';
import { useCanvasFolderDrop } from './use-folder-drop';

interface FolderMenuProps {
  folder: CanvasFolder;
  onNewSubfolder: (parent: CanvasFolder) => void;
  onRename: (folder: CanvasFolder) => void;
}

const FolderMenu = ({ folder, onNewSubfolder, onRename }: FolderMenuProps) => {
  const { createCanvas, deleteFolder } = useCanvasActions();
  const workbench = useService(WorkbenchService).workbench;
  return (
    <>
      <MenuItem
        prefixIcon={<EdgelessIcon />}
        onClick={e => createCanvas(folder.id, { at: inferOpenMode(e) })}
      >
        New canvas here
      </MenuItem>
      {!BUILD_CONFIG.isAndroid && (
        <MenuItem
          prefixIcon={<OpenInNewIcon />}
          onClick={() =>
            workbench.open(canvasFolderLink(folder.id), { at: 'new-tab' })
          }
        >
          Open in new tab
        </MenuItem>
      )}
      <MenuItem
        prefixIcon={<FolderIcon />}
        onClick={() => onNewSubfolder(folder)}
      >
        New subfolder
      </MenuItem>
      <MenuItem prefixIcon={<EditIcon />} onClick={() => onRename(folder)}>
        Rename
      </MenuItem>
      <CanvasMoveMenu folderId={folder.id} />
      <MenuSeparator />
      <MenuItem
        type="danger"
        prefixIcon={<DeleteIcon />}
        onClick={() => deleteFolder(folder)}
      >
        Delete
      </MenuItem>
    </>
  );
};

/** The icon the user picked for a folder in the sidebar, if any. */
const useCustomIcon = (folderId: string) => {
  const explorerIconService = useService(ExplorerIconService);
  const icon$ = useMemo(
    () => explorerIconService.icon$('folder', folderId),
    [explorerIconService, folderId]
  );
  return useLiveData(icon$)?.icon;
};

const menuContentOptions = {
  side: 'bottom',
  align: 'end',
  sideOffset: 12,
  alignOffset: -4,
} as const;

/** A folder on the Canvas page: a row in the list view, otherwise a low card. */
export const CanvasFolderItem = ({
  view,
  folder,
  onNewSubfolder,
  onRename,
}: FolderMenuProps & { view: DocListItemView }) => {
  const title = canvasFolderTitle(folder);
  const isList = view === 'list';

  const customIcon = useCustomIcon(folder.id);

  const { dropTargetRef, draggedOver } = useCanvasFolderDrop(folder.id);
  const { dragRef, CustomDragPreview } = useDraggable<AffineDNDData>(
    useCallback(
      (): DraggableOptions<AffineDNDData> => ({
        data: {
          entity: { type: 'canvas-folder', id: folder.id },
          from: { at: 'canvas:tree' },
        },
      }),
      [folder.id]
    )
  );

  const menu = (
    <FolderMenu
      folder={folder}
      onNewSubfolder={onNewSubfolder}
      onRename={onRename}
    />
  );

  return (
    <>
      <ContextMenu asChild items={menu}>
        <div
          ref={dropTargetRef}
          className={clsx(
            isList
              ? docStyles.listViewRoot
              : [docStyles.cardViewRoot, styles.card],
            styles.dropTarget
          )}
          data-testid="canvas-folder-item"
          data-folder-id={folder.id}
        >
          <WorkbenchLink
            ref={dragRef}
            draggable={false}
            to={canvasFolderLink(folder.id)}
            className={styles.link}
          >
            <div
              className={
                isList ? docStyles.listDragHandle : docStyles.cardDragHandle
              }
            >
              <DragHandle />
            </div>
            <div className={docStyles.listIcon}>
              <IconRenderer
                data={customIcon}
                fallback={<AnimatedFolderIcon open={draggedOver} />}
              />
            </div>
            <div className={isList ? styles.listText : styles.cardText}>
              <div className={docStyles.listTitle}>{title}</div>
              <div className={clsx(docStyles.listPreview, styles.count)}>
                {canvasCountLabel(canvasIdsIn(folder).length)}
              </div>
            </div>
          </WorkbenchLink>
          <Menu items={menu} contentOptions={menuContentOptions}>
            <IconButton
              className={styles.options}
              size={isList ? '20' : '16'}
              icon={<MoreVerticalIcon />}
              aria-label={`Options for ${title}`}
              data-testid="canvas-folder-options"
            />
          </Menu>
        </div>
      </ContextMenu>
      <CustomDragPreview>
        <div className={docStyles.dragPreview}>
          <div className={docStyles.listIcon}>
            <IconRenderer data={customIcon} fallback={<FolderIcon />} />
          </div>
          {title}
        </div>
      </CustomDragPreview>
    </>
  );
};
