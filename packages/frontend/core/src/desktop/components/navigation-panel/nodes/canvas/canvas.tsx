import { IconButton } from '@affine/component';
import { CanvasMoveMenu } from '@affine/core/components/canvas/move-menu';
import { useAsyncCallback } from '@affine/core/components/hooks/affine-async-hooks';
import type { CanvasFolder, CanvasItem } from '@affine/core/modules/canvas';
import { WorkspaceDialogService } from '@affine/core/modules/dialogs';
import { DocsService } from '@affine/core/modules/doc';
import { DocDisplayMetaService } from '@affine/core/modules/doc-display-meta';
import { GlobalContextService } from '@affine/core/modules/global-context';
import { WorkbenchService } from '@affine/core/modules/workbench';
import type { AffineDNDData } from '@affine/core/types/dnd';
import { OpenInNewIcon } from '@blocksuite/icons/rc';
import { useLiveData, useServices } from '@toeverything/infra';
import { useCallback, useMemo } from 'react';

import { NavigationPanelTreeNode } from '../../tree';
import type { NodeOperation } from '../../tree/types';
import { useNavigationPanelDocNodeOperations } from '../doc/operations';
import { useCanvasDrop } from './use-canvas-drop';

const noop = () => {};

/** One canvas in the sidebar's Canvases tree. */
export const NavigationPanelCanvasNode = ({
  item,
  ancestors,
}: {
  item: CanvasItem;
  ancestors: CanvasFolder[];
}) => {
  const { docId } = item;
  const {
    docsService,
    docDisplayMetaService,
    globalContextService,
    workbenchService,
    workspaceDialogService,
  } = useServices({
    DocsService,
    DocDisplayMetaService,
    GlobalContextService,
    WorkbenchService,
    WorkspaceDialogService,
  });
  const active =
    useLiveData(globalContextService.globalContext.docId.$) === docId;
  const title = useLiveData(docDisplayMetaService.title$(docId));
  const CanvasIcon = useLiveData(docDisplayMetaService.icon$(docId));
  const Icon = useCallback(
    ({ className }: { className?: string }) => (
      <CanvasIcon className={className} />
    ),
    [CanvasIcon]
  );

  const docOperations = useNavigationPanelDocNodeOperations(
    docId,
    useMemo(
      () => ({
        openInfoModal: () => workspaceDialogService.open('doc-info', { docId }),
        openNodeCollapsed: noop,
      }),
      [docId, workspaceDialogService]
    )
  );
  const operations = useMemo<NodeOperation[]>(
    () => [
      ...docOperations,
      {
        index: 0,
        inline: true,
        view: BUILD_CONFIG.isAndroid ? null : (
          <IconButton
            size="16"
            tooltip="Open in new tab"
            onClick={() =>
              workbenchService.workbench.openDoc(docId, { at: 'new-tab' })
            }
          >
            <OpenInNewIcon />
          </IconButton>
        ),
      },
      { index: 150, view: <CanvasMoveMenu docId={docId} /> },
    ],
    [docId, docOperations, workbenchService]
  );

  const handleRename = useAsyncCallback(
    (name: string) => docsService.changeDocTitle(docId, name),
    [docId, docsService]
  );

  const dndData = useMemo(
    () =>
      ({
        draggable: {
          entity: { type: 'doc', id: docId },
          from: { at: 'canvas:tree' },
        },
        dropTarget: { at: 'canvas:folder' },
      }) satisfies AffineDNDData,
    [docId]
  );
  const drop = useCanvasDrop(item, ancestors);

  return (
    <NavigationPanelTreeNode
      icon={Icon}
      name={title}
      to={`/${docId}`}
      active={active}
      collapsed
      setCollapsed={noop}
      collapsible={false}
      renameable
      renameableGuard={{ docId, action: 'Doc_Update' }}
      onRename={handleRename}
      operations={operations}
      explorerIconConfig={{ where: 'doc', id: docId }}
      dndData={dndData}
      canDrop={drop.canDrop}
      onDrop={drop.onDrop}
      dropEffect={drop.dropEffect}
      data-testid={`navigation-panel-canvas-${docId}`}
    />
  );
};
