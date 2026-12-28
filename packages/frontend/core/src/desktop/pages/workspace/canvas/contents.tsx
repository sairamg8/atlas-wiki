import type { MasonryGroup } from '@affine/component';
import { ActionButton } from '@affine/core/components/affine/empty/action-button';
import docsIllustrationDark from '@affine/core/components/affine/empty/assets/docs.dark.png';
import docsIllustrationLight from '@affine/core/components/affine/empty/assets/docs.light.png';
import { EmptyLayout } from '@affine/core/components/affine/empty/layout';
import { CanvasMoveSelected } from '@affine/core/components/canvas/move-selected';
import {
  createDocExplorerContext,
  DocExplorerContext,
} from '@affine/core/components/explorer/context';
import { DocsExplorer } from '@affine/core/components/explorer/docs-view/docs-list';
import type { ExplorerDisplayPreference } from '@affine/core/components/explorer/types';
import { updateExplorerGroups } from '@affine/core/components/explorer/update-groups';
import { useSelectAllDocsShortcut } from '@affine/core/components/explorer/use-select-all-shortcut';
import {
  canvasCountLabel,
  useCanvasActions,
} from '@affine/core/components/hooks/affine/use-canvas-actions';
import { type CanvasFolder, CanvasService } from '@affine/core/modules/canvas';
import { CANVAS_ROOT_ID } from '@affine/core/modules/organize';
import { inferOpenMode } from '@affine/core/utils';
import { EdgelessIcon } from '@blocksuite/icons/rc';
import { LiveData, useLiveData, useService } from '@toeverything/infra';
import { useLayoutEffect, useMemo, useState } from 'react';

import { CanvasFolderItem } from './folder-item';

const EmptyFolder = ({ folder }: { folder: CanvasFolder }) => {
  const { createCanvas } = useCanvasActions();
  const isTopLevel = folder.id === CANVAS_ROOT_ID;
  return (
    <EmptyLayout
      style={{ height: '100%' }}
      illustrationLight={docsIllustrationLight}
      illustrationDark={docsIllustrationDark}
      title={isTopLevel ? 'No canvases yet' : 'This folder is empty'}
      description={
        isTopLevel
          ? 'Draw and plan on a canvas. Canvases stay apart from your docs.'
          : 'Create a canvas here, or move one in.'
      }
      action={
        <ActionButton
          prefix={<EdgelessIcon />}
          onClick={e => createCanvas(folder.id, { at: inferOpenMode(e) })}
          data-testid="canvas-empty-new"
        >
          New canvas
        </ActionButton>
      }
    />
  );
};

const selectionLabel = (count: number) => `${canvasCountLabel(count)} selected`;

/**
 * What the open folder holds: its folders, then its canvases, in their own
 * order. Give it the folder's id as `key`, so that the selection and the
 * scroll position of one folder do not carry over to the next.
 */
export const CanvasFolderContents = ({
  folder,
  displayPreference,
  onNewSubfolder,
  onRename,
}: {
  folder: CanvasFolder;
  displayPreference: ExplorerDisplayPreference;
  onNewSubfolder: (parent: CanvasFolder) => void;
  onRename: (folder: CanvasFolder) => void;
}) => {
  const isLoading = useLiveData(useService(CanvasService).isLoading$);

  const groups = useMemo(
    () => [
      {
        key: '',
        items: folder.children.flatMap(entry =>
          entry.type === 'canvas' ? [entry.docId] : []
        ),
      },
    ],
    [folder]
  );
  const [explorer] = useState(() => ({
    ...createDocExplorerContext(displayPreference),
    groups$: new LiveData(groups),
  }));
  useSelectAllDocsShortcut(explorer);

  useLayoutEffect(() => {
    explorer.displayPreference$.next(displayPreference);
  }, [displayPreference, explorer]);

  useLayoutEffect(() => {
    updateExplorerGroups(explorer, groups);
  }, [explorer, groups]);

  const view = useLiveData(explorer.view$) ?? 'list';
  const folderGroup = useMemo<MasonryGroup | undefined>(() => {
    const items = folder.children.flatMap(entry =>
      entry.type === 'folder'
        ? [
            {
              id: entry.id,
              height: view === 'list' ? 42 : 76,
              children: (
                <CanvasFolderItem
                  folder={entry}
                  view={view}
                  onNewSubfolder={onNewSubfolder}
                  onRename={onRename}
                />
              ),
            },
          ]
        : []
    );
    return items.length > 0
      ? { id: 'canvas-folders', height: 0, items }
      : undefined;
  }, [folder, onNewSubfolder, onRename, view]);

  if (folder.children.length === 0) {
    return isLoading ? null : <EmptyFolder folder={folder} />;
  }
  return (
    <DocExplorerContext.Provider value={explorer}>
      <DocsExplorer
        leadingGroup={folderGroup}
        selectionLabel={selectionLabel}
        selectionActions={<CanvasMoveSelected folderId={folder.id} />}
      />
    </DocExplorerContext.Provider>
  );
};
