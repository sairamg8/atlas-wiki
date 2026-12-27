import { useExplorerDisplayPreference } from '@affine/core/components/explorer/display-preference';
import {
  type CanvasFolder,
  canvasFolderPath,
  CanvasService,
} from '@affine/core/modules/canvas';
import {
  ViewBody,
  ViewHeader,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { AllDocSidebarTabs } from '../layouts/all-doc-sidebar-tabs';
import { CanvasFolderContents } from './contents';
import { canvasFolderLink, canvasFolderTitle } from './folder-link';
import { FolderNameModal } from './folder-name-modal';
import { CanvasHeader } from './header';
import * as styles from './index.css';

/**
 * Atlas: the Canvas screen, one folder at a time like a file manager.
 * `/canvas` is the top level, `/canvas?folder=<id>` a folder.
 */
export const Component = () => {
  const canvasService = useService(CanvasService);
  const workbench = useService(WorkbenchService).workbench;
  const tree = useLiveData(canvasService.tree$);
  const [searchParams] = useSearchParams();
  const folderId = searchParams.get('folder');

  // A folder that is gone or was never there shows the top level.
  const path = useMemo(
    () => (folderId ? canvasFolderPath(tree, folderId) : null) ?? [tree],
    [folderId, tree]
  );
  const folder = path[path.length - 1];
  const title = canvasFolderTitle(folder);

  const { viewMode, setViewMode, displayPreference } =
    useExplorerDisplayPreference({
      viewModeKey: 'canvasMode',
      displayPreferenceKeyPrefix: 'canvasDisplayPreference:',
    });
  const ungrouped = useMemo(
    () => ({ ...displayPreference, groupBy: undefined }),
    [displayPreference]
  );

  // The dialog lives here, not in the folder rows: a row goes away when the
  // list scrolls or the phone keyboard opens, and would take it along.
  const [naming, setNaming] = useState<{
    action: 'create' | 'rename';
    /** The new folder's parent, or the folder to rename. */
    folder: CanvasFolder;
  } | null>(null);
  const askNewFolder = useCallback(
    (parent: CanvasFolder) => setNaming({ action: 'create', folder: parent }),
    []
  );
  const askRename = useCallback(
    (target: CanvasFolder) => setNaming({ action: 'rename', folder: target }),
    []
  );
  const stopNaming = useCallback(() => setNaming(null), []);

  const createFolder = (name: string, parentId: string) => {
    // The parent can be deleted while the dialog is open.
    const exists = canvasFolderPath(canvasService.tree$.value, parentId);
    canvasService.createFolder(name, exists ? parentId : null);
    // Show where a subfolder of another folder went.
    if (exists && parentId !== folder.id) {
      workbench.open(canvasFolderLink(parentId));
    }
  };
  const renameFolder = (name: string, id: string) => {
    if (canvasFolderPath(canvasService.tree$.value, id)) {
      canvasService.renameFolder(id, name);
    }
  };

  return (
    <>
      <ViewTitle title={title} />
      <ViewIcon icon="canvas" />
      <ViewHeader>
        <CanvasHeader
          folder={folder}
          ancestors={path.slice(0, -1)}
          view={viewMode}
          onViewChange={setViewMode}
          onNewFolder={askNewFolder}
        />
      </ViewHeader>
      <ViewBody>
        <div className={styles.body} data-testid="canvas-page">
          <CanvasFolderContents
            key={folder.id}
            folder={folder}
            displayPreference={ungrouped}
            onNewSubfolder={askNewFolder}
            onRename={askRename}
          />
        </div>
      </ViewBody>
      <AllDocSidebarTabs />
      {naming?.action === 'create' ? (
        <FolderNameModal
          title="New folder"
          confirmText="Create"
          onSubmit={name => createFolder(name, naming.folder.id)}
          onClose={stopNaming}
        />
      ) : null}
      {naming?.action === 'rename' ? (
        <FolderNameModal
          title="Rename folder"
          confirmText="Rename"
          currentName={naming.folder.name}
          onSubmit={name => renameFolder(name, naming.folder.id)}
          onClose={stopNaming}
        />
      ) : null}
    </>
  );
};
