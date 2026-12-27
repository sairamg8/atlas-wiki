/**
 * @vitest-environment happy-dom
 */
import { AFFiNE_WORKSPACE_DB_SCHEMA } from '@affine/core/modules/db/schema';
import { WorkspaceDBService } from '@affine/core/modules/db/services/db';
import { DocsService } from '@affine/core/modules/doc';
import { OrganizeService } from '@affine/core/modules/organize';
import { FolderNode } from '@affine/core/modules/organize/entities/folder-node';
import { FolderTree } from '@affine/core/modules/organize/entities/folder-tree';
import { FolderStore } from '@affine/core/modules/organize/stores/folder';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import {
  createORMClient,
  Framework,
  FrameworkRoot,
  LiveData,
  YjsDBAdapter,
} from '@toeverything/infra';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Doc as YDoc } from 'yjs';

type Dialog = { description: string; onConfirm: () => Promise<void> };
const mocks = vi.hoisted(() => ({
  dialog: null as Dialog | null,
  deleted: [] as string[],
}));

vi.mock('@affine/component', () => ({
  IconButton: ({ icon: _, tooltip: _t, variant: _v, ...props }: any) => (
    <button {...props} />
  ),
  toast: vi.fn(),
  useConfirmModal: () => ({
    openConfirmModal: (dialog: Dialog) => {
      mocks.dialog = dialog;
    },
  }),
}));
vi.mock(
  '@affine/core/components/hooks/affine/use-block-suite-meta-helper',
  () => ({
    useBlockSuiteMetaHelper: () => ({
      permanentlyDeletePage: (id: string) => mocks.deleted.push(id),
      restoreFromTrash: vi.fn(),
    }),
  })
);
vi.mock('@affine/core/components/hooks/affine/use-canvas-actions', () => ({
  canvasCountLabel: (count: number) => `${count} canvases`,
}));
vi.mock('@affine/core/modules/workbench', () => ({
  WorkbenchService: class {},
}));

import { TrashedFolders } from './trashed-folders';

/** The real folder store and Trash list. Docs are only an id and a trash flag. */
function setup(trashedDocs: string[]) {
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => new YDoc({ guid }),
    })
  );
  const folders = Object.assign(db.folders, {
    isLoading$: new LiveData(false),
  });
  const docs = {
    list: {
      doc$: (id: string) =>
        new LiveData({ trash$: new LiveData(trashedDocs.includes(id)) }),
    },
  };
  const framework = new Framework();
  framework
    .service(WorkspaceDBService, () => ({ db: { folders } }) as never)
    .service(DocsService, () => docs as never)
    .service(OrganizeService)
    .entity(FolderTree, [FolderStore])
    .entity(FolderNode, [FolderStore])
    .store(FolderStore, [WorkspaceDBService]);
  const provider = framework.provider();
  const store = provider.get(FolderStore);

  const addFolder = (name: string, docIds: string[]) => {
    const id = store.createFolder(null, name, name);
    docIds.forEach(docId => store.createLink(id, 'doc', docId, docId));
    return id;
  };
  /** Clicks Delete in the row and confirms. Returns what the dialog said. */
  const deleteRow = async (name: string) => {
    const ui = render(
      <FrameworkRoot framework={provider}>
        <TrashedFolders canManage />
      </FrameworkRoot>
    );
    const rows = ui.getAllByTestId('trashed-folder-toggle');
    const index = rows.findIndex(row => row.textContent?.startsWith(name));
    fireEvent.click(ui.getAllByTestId('trashed-folder-delete')[index]);
    await act(async () => mocks.dialog?.onConfirm());
    cleanup();
    return mocks.dialog?.description;
  };
  return { store, addFolder, deleteRow };
}

beforeEach(() => {
  mocks.dialog = null;
  mocks.deleted = [];
});
afterEach(cleanup);

test('deletes a folder with the docs in it that are in Trash', async () => {
  const { store, addFolder, deleteRow } = setup(['a', 'b']);
  const work = addFolder('Work', ['a', 'b', 'restored']);
  store.trashFolder(work, ['a', 'b', 'restored']);

  const said = await deleteRow('Work');
  expect(mocks.deleted.sort()).toEqual(['a', 'b']);
  expect(store.isFolder(work)).toBe(false);
  expect(said).toContain('The folder and 2 docs in it');
});

test('deleting the leftover of a folder two devices trashed keeps the folder and its docs', async () => {
  const { store, addFolder, deleteRow } = setup(['plan']);
  const work = addFolder('Work', ['plan']);
  // Each device made its own Trash record, and the folder is in the last one.
  store.trashFolder(work, ['plan']);
  const record = store.trashFolder(work, ['plan']);

  const said = await deleteRow('Untitled folder');
  expect(mocks.deleted).toEqual([]);
  expect(store.trashedFolderRoot(record)?.id).toBe(work);
  expect(said).toBe('Only this entry will be deleted. Its docs stay in Trash.');

  // The other record still takes the folder and its docs along.
  await deleteRow('Work');
  expect(mocks.deleted).toEqual(['plan']);
});

test('a doc that another folder in Trash also holds is deleted only with the last one', async () => {
  const { store, addFolder, deleteRow } = setup(['shared', 'own']);
  const alpha = addFolder('Alpha', ['shared']);
  const beta = addFolder('Beta', ['shared', 'own']);
  store.trashFolder(alpha, ['shared']);
  store.trashFolder(beta, ['own']);

  const said = await deleteRow('Beta');
  expect(mocks.deleted).toEqual(['own']);
  expect(said).toContain('The folder and 1 doc in it');

  await deleteRow('Alpha');
  expect(mocks.deleted).toEqual(['own', 'shared']);
});
