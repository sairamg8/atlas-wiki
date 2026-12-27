import { IconButton, Menu, MenuItem } from '@affine/component';
import type { CanvasFolder } from '@affine/core/modules/canvas';
import {
  WorkbenchLink,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { FolderIcon, MoreHorizontalIcon } from '@blocksuite/icons/rc';
import { useService } from '@toeverything/infra';
import clsx from 'clsx';

import { canvasFolderLink, canvasFolderTitle } from './folder-link';
import * as styles from './header.css';
import { useCanvasFolderDrop } from './use-folder-drop';

const Separator = () => (
  <span className={styles.separator} aria-hidden>
    /
  </span>
);

/** Opens the folder; a canvas or folder dropped on it moves there. */
const AncestorLink = ({ folder }: { folder: CanvasFolder }) => {
  const { dropTargetRef } = useCanvasFolderDrop(folder.id);
  const title = canvasFolderTitle(folder);
  return (
    <WorkbenchLink
      ref={dropTargetRef}
      draggable={false}
      to={canvasFolderLink(folder.id)}
      className={styles.ancestor}
      title={title}
    >
      {title}
    </WorkbenchLink>
  );
};

const MiddleFoldersMenu = ({ folders }: { folders: CanvasFolder[] }) => {
  const workbench = useService(WorkbenchService).workbench;
  return (
    <Menu
      items={folders.map(folder => (
        <MenuItem
          key={folder.id}
          prefixIcon={<FolderIcon />}
          onSelect={() => workbench.open(canvasFolderLink(folder.id))}
        >
          {canvasFolderTitle(folder)}
        </MenuItem>
      ))}
    >
      <IconButton
        size="16"
        icon={<MoreHorizontalIcon />}
        aria-label="Folders in between"
      />
    </Menu>
  );
};

/** "Canvas / Folder / Subfolder"; everything but the open folder is a link. */
export const CanvasBreadcrumb = ({
  folder,
  ancestors,
}: {
  folder: CanvasFolder;
  /** The folders around `folder`, top level first. */
  ancestors: CanvasFolder[];
}) => {
  const [top, ...middle] = ancestors;
  const title = canvasFolderTitle(folder);
  return (
    <nav
      className={styles.breadcrumb}
      aria-label="Folder path"
      data-testid="canvas-breadcrumb"
    >
      {top ? (
        <div className={styles.step}>
          <AncestorLink folder={top} />
          <Separator />
        </div>
      ) : null}
      {middle.length > 0 ? (
        <div className={clsx(styles.step, styles.middleMenu)}>
          <MiddleFoldersMenu folders={middle} />
          <Separator />
        </div>
      ) : null}
      {middle.map(ancestor => (
        <div key={ancestor.id} className={clsx(styles.step, styles.middleStep)}>
          <AncestorLink folder={ancestor} />
          <Separator />
        </div>
      ))}
      <div className={styles.openFolder} title={title} aria-current="page">
        {title}
      </div>
    </nav>
  );
};
