import {
  createIdentifier,
  createORMClient,
  Framework,
  LiveData,
  YjsDBAdapter,
} from '@toeverything/infra';
import { expect, test } from 'vitest';
import { Doc as YDoc } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../../db/schema';
import { CANVAS_ROOT_ID } from '../../organize/constants';
import { FolderStore } from '../../organize/stores/folder';
import { CanvasService } from '../services/canvas';
import type { CanvasFolder } from '../tree';

/** Canvas folders Home and Work, moved into each other by two devices. */
function setup(canvasIds: string[]) {
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => new YDoc({ guid }),
    })
  );
  Object.assign(db.folders, { isLoading$: new LiveData(false) });
  const ids$ = new LiveData(canvasIds);
  const docs = {
    propertyValues$: () => ids$.map(ids => new Map(ids.map(id => [id, true]))),
    allNonTrashDocIds$: () => ids$,
    list: { doc$: () => new LiveData(null) },
  };
  const FakeDb = createIdentifier<object>('FakeWorkspaceDB');
  const FakeDocs = createIdentifier<object>('FakeDocs');
  const framework = new Framework();
  framework
    .impl(FakeDb, { db })
    .impl(FakeDocs, docs)
    .store(FolderStore, [FakeDb as never])
    .service(CanvasService, [FakeDocs as never, FolderStore]);
  const provider = framework.provider();
  const row = (
    id: string,
    parentId: string | null,
    data: string,
    index: string
  ) => db.folders.create({ id, parentId, type: 'folder', data, index });
  row(CANVAS_ROOT_ID, null, 'Canvas', 'a0');
  row('home', 'work', 'Home', 'a3');
  row('work', 'home', 'Work', 'a4');
  row('other', CANVAS_ROOT_ID, 'Other', 'a5');
  canvasIds.forEach(id => db.docProperties.create({ id, isCanvas: true }));

  const canvases = provider.get(CanvasService);
  const store = provider.get(FolderStore);
  const show = (node: CanvasFolder): string =>
    node.children
      .map(entry =>
        entry.type === 'canvas' ? entry.docId : `${entry.name}[${show(entry)}]`
      )
      .join(', ');
  return { db, store, canvases, show: () => show(canvases.tree$.value) };
}

test('a canvas moves between the two folders, with one link left', () => {
  const { canvases, show, store } = setup(['plan']);
  store.createLink('home', 'doc', 'plan', 'a9');
  expect(show()).toBe('Other[], Home[Work[], plan]');

  canvases.moveCanvas('plan', 'work');
  expect(show()).toBe('Home[Work[plan]], Other[]');
  canvases.moveCanvas('plan', 'home');
  expect(show()).toBe('Home[plan, Work[]], Other[]');
  expect(store.linksTo('plan')).toHaveLength(1);
});

test('the next move removes the links that earlier tries left', () => {
  const { canvases, show, store } = setup(['plan']);
  store.createLink('home', 'doc', 'plan', 'a1');
  store.createLink('work', 'doc', 'plan', 'a2');
  store.createLink('work', 'doc', 'plan', 'a6');
  const docsFolder = store.createFolder(null, 'Docs', 'a1');
  store.createLink(docsFolder, 'doc', 'plan', 'a1');

  canvases.moveCanvas('plan', 'other');
  expect(show()).toBe('Home[Work[]], Other[plan]');
  // The link in the docs' Folders is the user's own.
  expect(
    store
      .linksTo('plan')
      .map(link => String(link.parentId))
      .sort()
  ).toEqual(['other', docsFolder].sort());
});

test('also when the canvas had been moved out of the folders', () => {
  const { canvases, show, store } = setup(['plan']);
  store.createLink('other', 'doc', 'plan', 'a1');
  store.createLink('home', 'doc', 'plan', 'a2');
  expect(show()).toBe('Other[plan]');

  canvases.moveCanvas('plan', null);
  expect(show()).toBe('plan, Home[Work[]], Other[]');
  expect(store.linksTo('plan')).toHaveLength(1);
});

test('moving or deleting the inner folder leaves the outer one', async () => {
  const moved = setup(['plan']);
  moved.store.createLink('home', 'doc', 'plan', 'a9');
  moved.canvases.moveFolder('work', 'other');
  expect(moved.show()).toBe('Home[plan], Other[Work[]]');

  const { canvases, db, show, store } = setup(['plan']);
  store.createLink('home', 'doc', 'plan', 'a9');
  await canvases.trashFolder('work');
  expect(show()).toBe('Home[plan], Other[]');
  const [record] = db.folders.find({ type: 'trashed-folder' });
  store.restoreTrashedFolder(record.id);
  expect(show()).toBe('Home[Work[], plan], Other[]');
});
