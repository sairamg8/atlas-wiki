import {
  createIdentifier,
  createORMClient,
  Framework,
  YjsDBAdapter,
} from '@toeverything/infra';
import { expect, test } from 'vitest';
import { Doc as YDoc } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../../db/schema';
import { FolderNode } from '../entities/folder-node';
import { FolderTree } from '../entities/folder-tree';
import { FolderStore } from '../stores/folder';

function setup() {
  const docs = new Map<string, YDoc>();
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => {
        const doc = docs.get(guid) ?? new YDoc({ guid });
        docs.set(guid, doc);
        return doc;
      },
    })
  );
  const FakeDb = createIdentifier<{ db: typeof db }>('FakeWorkspaceDB');
  const framework = new Framework();
  framework
    .impl(FakeDb, { db })
    .store(FolderStore, [FakeDb as never])
    .entity(FolderNode, [FolderStore])
    .entity(FolderTree, [FolderStore]);
  const provider = framework.provider();
  return {
    db,
    store: provider.get(FolderStore),
    tree: provider.createEntity(FolderTree),
  };
}

test('link suggestions include nested folders in each live root of the doc', () => {
  const { store } = setup();
  const a = store.createFolder(null, 'A', 'a0');
  const b = store.createFolder(null, 'B', 'a1');
  const child = store.createFolder(a, 'Child', 'a0');
  store.createLink(child, 'doc', 'current', 'a0');
  store.createLink(a, 'doc', 'peer', 'a1');
  store.createLink(b, 'doc', 'other', 'a0');
  expect(store.docsInSameRoot('current')).toEqual(new Set(['current', 'peer']));
  store.createLink(b, 'doc', 'current', 'a1');
  expect(store.docsInSameRoot('current')).toEqual(
    new Set(['current', 'peer', 'other'])
  );
  store.trashFolder(b, []);
  expect(store.docsInSameRoot('current')).toEqual(new Set(['current', 'peer']));
  expect(store.docsInSameRoot('unfiled').size).toBe(0);
});

test('a doc that left a trashed folder is no longer listed under it', () => {
  const { db, store, tree } = setup();
  const seen: string[][] = [];
  const subscription = tree.docIdsInTrashedFolders$.subscribe(ids =>
    seen.push([...ids].sort())
  );
  const folder = store.createFolder(null, 'F', 'a0');
  const other = store.createFolder(null, 'G', 'a1');
  store.createLink(folder, 'doc', 'moved', 'a0');
  store.createLink(folder, 'doc', 'kept', 'a1');
  expect(seen.at(-1)).toEqual([]);

  store.trashFolder(folder, ['moved', 'kept']);
  expect(seen.at(-1)).toEqual(['kept', 'moved']);

  // The other device had moved the doc before it got the deletion.
  const [link] = db.folders.find({ data: 'moved' });
  store.moveNode(link.id, other, 'a0');
  expect(seen.at(-1)).toEqual(['kept']);
  // The record still names it, for Restore.
  expect(tree.trashedFolders$.value[0].docIds).toEqual(['moved', 'kept']);
  subscription.unsubscribe();
});

test('a folder keeps its name when the new one is empty or only spaces', () => {
  const { db, store, tree } = setup();
  const id = store.createFolder(null, 'Plans', 'a0');
  const [folder] = tree.rootFolder.children$.value;
  folder.rename('');
  folder.rename('   ');
  expect(db.folders.get(id)?.data).toBe('Plans');
  folder.rename('  Ideas ');
  expect(db.folders.get(id)?.data).toBe('Ideas');
});
