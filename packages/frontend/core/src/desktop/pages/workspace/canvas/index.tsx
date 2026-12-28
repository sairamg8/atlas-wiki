import { notify } from '@affine/component';
import { CanvasRenameContext } from '@affine/core/components/canvas/rename-menu';
import { useExplorerDisplayPreference } from '@affine/core/components/explorer/display-preference';
import {
  type CanvasFolder,
  canvasFolderPath,
  CanvasService,
} from '@affine/core/modules/canvas';
import { DocsService } from '@affine/core/modules/doc';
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
  const docsService = useService(DocsService);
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

  const [canvasToRename, setCanvasToRename] = useState<{
    docId: string;
    title: string;
  } | null>(null);
  const askRenameCanvas = useCallback(
    (docId: string) => {
      const title = docsService.list.doc$(docId).value?.title$.value ?? '';
      setCanvasToRename({ docId, title });
    },
    [docsService]
  );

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
  const renameCanvas = (name: string, docId: string) => {
    docsService.changeDocTitle(docId, name).catch(error => {
      notify.error({
        title: `Could not rename the canvas to "${name}"`,
        message: error instanceof Error ? error.message : String(error),
      });
    });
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
          <CanvasRenameContext.Provider value={askRenameCanvas}>
            <CanvasFolderContents
              key={folder.id}
              folder={folder}
              displayPreference={ungrouped}
              onNewSubfolder={askNewFolder}
              onRename={askRename}
            />
          </CanvasRenameContext.Provider>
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
      {canvasToRename ? (
        <FolderNameModal
          title="Rename canvas"
          confirmText="Rename"
          inputLabel="Canvas name"
          currentName={canvasToRename.title}
          onSubmit={name => renameCanvas(name, canvasToRename.docId)}
          onClose={() => setCanvasToRename(null)}
        />
      ) : null}
    </>
  );
};
