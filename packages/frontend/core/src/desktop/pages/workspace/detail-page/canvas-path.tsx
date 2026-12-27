import { Button } from '@affine/component';
import {
  canvasFolderPath,
  CanvasService,
  findCanvas,
} from '@affine/core/modules/canvas';
import {
  ViewService,
  WorkbenchLink,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { EdgelessIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useMemo } from 'react';

import { canvasFolderLink, canvasFolderTitle } from '../canvas/folder-link';
import * as styles from './canvas-path.css';

export const CANVASES_TAB = 'canvases';

/** Atlas: "Canvas / Folder / Subfolder /" in front of an open canvas's title. */
export const CanvasPath = ({ docId }: { docId: string }) => {
  const tree = useLiveData(useService(CanvasService).tree$);
  // A canvas in Trash is in no folder: only the top level is left to show.
  const path = useMemo(() => {
    const found = findCanvas(tree, docId);
    return (found && canvasFolderPath(tree, found.folder.id)) ?? [tree];
  }, [docId, tree]);

  return (
    <nav
      className={styles.root}
      aria-label="Canvas location"
      data-testid="canvas-path"
    >
      {path.map(folder => {
        const title = canvasFolderTitle(folder);
        return (
          <div key={folder.id} className={styles.step}>
            {/* Dragging anywhere in this header drags the canvas itself. */}
            <WorkbenchLink
              draggable={false}
              to={canvasFolderLink(folder.id)}
              className={styles.link}
              title={title}
            >
              {title}
            </WorkbenchLink>
            <span className={styles.separator} aria-hidden>
              /
            </span>
          </div>
        );
      })}
    </nav>
  );
};

/** Shows or hides the Canvases tab of the right side panel. */
export const CanvasesPanelButton = () => {
  const workbench = useService(WorkbenchService).workbench;
  const view = useService(ViewService).view;
  const panelOpen = useLiveData(workbench.sidebarOpen$);
  const activeTab = useLiveData(view.activeSidebarTab$);
  const showing = !!panelOpen && activeTab?.id === CANVASES_TAB;

  const toggle = useCallback(() => {
    if (showing) {
      workbench.closeSidebar();
      return;
    }
    view.activeSidebarTab(CANVASES_TAB);
    workbench.openSidebar();
  }, [showing, view, workbench]);

  return (
    <Button
      className={styles.panelButton}
      contentClassName={styles.panelButtonLabel}
      prefix={<EdgelessIcon />}
      aria-label="Canvases"
      aria-pressed={showing}
      tooltip={showing ? 'Hide canvases' : 'Show all canvases'}
      onClick={toggle}
      data-testid="canvases-panel-button"
    >
      Canvases
    </Button>
  );
};
