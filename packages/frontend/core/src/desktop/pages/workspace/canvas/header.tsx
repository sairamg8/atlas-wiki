import { Button } from '@affine/component';
import { ViewToggle } from '@affine/core/components/explorer/display-menu/view-toggle';
import type { DocListItemView } from '@affine/core/components/explorer/docs-view/doc-list-item';
import { useCanvasActions } from '@affine/core/components/hooks/affine/use-canvas-actions';
import type { CanvasFolder } from '@affine/core/modules/canvas';
import { inferOpenMode } from '@affine/core/utils';
import { AddOrganizeIcon, PlusIcon } from '@blocksuite/icons/rc';

import { CanvasBreadcrumb } from './breadcrumb';
import * as styles from './header.css';

export const CanvasHeader = ({
  folder,
  ancestors,
  view,
  onViewChange,
  onNewFolder,
}: {
  /** The open folder. */
  folder: CanvasFolder;
  /** The folders around it, top level first. */
  ancestors: CanvasFolder[];
  view: DocListItemView;
  onViewChange: (view: DocListItemView) => void;
  onNewFolder: (parent: CanvasFolder) => void;
}) => {
  const { createCanvas } = useCanvasActions();
  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <CanvasBreadcrumb folder={folder} ancestors={ancestors} />
        <div className={styles.actions}>
          <div className={styles.viewToggle}>
            <ViewToggle view={view} onViewChange={onViewChange} />
          </div>
          <Button
            contentClassName={styles.actionLabel}
            prefix={<AddOrganizeIcon />}
            aria-label="New folder"
            onClick={() => onNewFolder(folder)}
            data-testid="canvas-new-folder"
          >
            New folder
          </Button>
          <Button
            contentClassName={styles.actionLabel}
            variant="primary"
            prefix={<PlusIcon />}
            aria-label="New canvas"
            // A double click makes one canvas, not two.
            onClick={e =>
              e.detail < 2 && createCanvas(folder.id, { at: inferOpenMode(e) })
            }
            data-testid="canvas-new"
          >
            New canvas
          </Button>
        </div>
      </div>
    </div>
  );
};
