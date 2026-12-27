import { Button, IconButton, Skeleton } from '@affine/component';
import {
  NEW_CANVAS_FOLDER_NAME,
  useCanvasActions,
} from '@affine/core/components/hooks/affine/use-canvas-actions';
import { NavigationPanelCanvasEntries } from '@affine/core/desktop/components/navigation-panel/nodes/canvas/folder';
import { NavigationPanelTreeRoot } from '@affine/core/desktop/components/navigation-panel/tree';
import {
  canvasFolderPath,
  CanvasService,
  findCanvas,
} from '@affine/core/modules/canvas';
import { NavigationPanelService } from '@affine/core/modules/navigation-panel';
import { inferOpenMode } from '@affine/core/utils';
import { AddOrganizeIcon, OpenInNewIcon, PlusIcon } from '@blocksuite/icons/rc';
import { useLiveData, useServices } from '@toeverything/infra';
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import * as styles from './canvases.css';

/** Opens the folders around a canvas and scrolls to its row. */
const useRevealCanvas = (
  docId: string,
  containerRef: RefObject<HTMLElement | null>
) => {
  const { canvasService, navigationPanelService } = useServices({
    CanvasService,
    NavigationPanelService,
  });
  const listed = !!findCanvas(useLiveData(canvasService.tree$), docId);

  // Once per opened canvas: a folder the user closes after that stays closed.
  useEffect(() => {
    const tree = canvasService.tree$.value;
    const found = listed ? findCanvas(tree, docId) : null;
    if (!found) return;
    const [, ...folders] = canvasFolderPath(tree, found.folder.id) ?? [];
    folders.forEach(folder =>
      navigationPanelService.setCollapsed(['canvases', folder.id], false)
    );
    const frame = requestAnimationFrame(() =>
      containerRef.current
        ?.querySelector(`[data-testid="navigation-panel-canvas-${docId}"]`)
        ?.scrollIntoView({ block: 'nearest' })
    );
    return () => cancelAnimationFrame(frame);
  }, [canvasService, containerRef, docId, listed, navigationPanelService]);
};

/** Atlas: all canvases and their folders, beside the open canvas. */
export const CanvasesPanel = ({ docId }: { docId: string }) => {
  const { canvasService } = useServices({ CanvasService });
  const { createCanvas } = useCanvasActions();
  const tree = useLiveData(canvasService.tree$);
  const isLoading = useLiveData(canvasService.isLoading$);
  const [newFolderId, setNewFolderId] = useState<string | null>(null);
  const forgetNewFolder = useCallback(() => setNewFolderId(null), []);
  const containerRef = useRef<HTMLDivElement>(null);
  useRevealCanvas(docId, containerRef);

  return (
    <div
      ref={containerRef}
      className={styles.root}
      data-testid="canvases-panel"
    >
      <div className={styles.actions}>
        <Button
          className={styles.newCanvas}
          prefix={<PlusIcon />}
          onClick={e => createCanvas(null, { at: inferOpenMode(e) })}
        >
          New canvas
        </Button>
        <IconButton
          size="20"
          tooltip="New canvas in new tab"
          aria-label="New canvas in new tab"
          onClick={() => createCanvas(null, { at: 'new-tab' })}
        >
          <OpenInNewIcon />
        </IconButton>
        <IconButton
          size="20"
          tooltip="New folder"
          aria-label="New folder"
          onClick={() =>
            setNewFolderId(canvasService.createFolder(NEW_CANVAS_FOLDER_NAME))
          }
        >
          <AddOrganizeIcon />
        </IconButton>
      </div>
      <NavigationPanelTreeRoot placeholder={isLoading ? <Skeleton /> : null}>
        <NavigationPanelCanvasEntries
          folder={tree}
          newFolderId={newFolderId}
          onNewFolderShown={forgetNewFolder}
        />
      </NavigationPanelTreeRoot>
    </div>
  );
};
