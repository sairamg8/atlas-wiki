import {
  createIdentifier,
  createORMClient,
  Framework,
  LiveData,
  YjsDBAdapter,
} from '@toeverything/infra';
import { describe, expect, test } from 'vitest';
import { Doc as YDoc } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../../db/schema';
import type { DocCreateOptions } from '../../doc/types';
import { CANVAS_ROOT_ID } from '../../organize/constants';
import { FolderStore } from '../../organize/stores/folder';
import { CanvasService } from '../services/canvas';
import { type CanvasFolder, canvasIdsIn } from '../tree';

type FakeDoc = {
  id: string;
  title: string;
  trash: boolean;
  isCanvas: boolean;
};

/** The parts of DocsService a canvas uses. */
function createDocs() {
  const docs$ = new LiveData<FakeDoc[]>([]);
  let seq = 0;
  const patch = (id: string, change: Partial<FakeDoc>) =>
    docs$.next(docs$.value.map(d => (d.id === id ? { ...d, ...change } : d)));
  const service = {
    propertyValues$: () =>
      docs$.map(docs => new Map(docs.map(d => [d.id, d.isCanvas]))),
    allNonTrashDocIds$: () =>
      docs$.map(docs => docs.filter(d => !d.trash).map(d => d.id)),
    createDoc: (options: DocCreateOptions = {}) => {
      const title = options.title ?? '';
      const id = title || `doc-${++seq}`;
      const isCanvas = options.isCanvas ?? false;
      docs$.next([...docs$.value, { id, title, trash: false, isCanvas }]);
      return { id };
    },
    duplicate: async (sourceId: string, targetId: string) => {
      const source = docs$.value.find(d => d.id === sourceId);
      patch(targetId, { title: `${source?.title}(1)` });
      return targetId;
    },
    changeDocTitle: async (id: string, title: string) => patch(id, { title }),
    list: {
      doc$: (id: string) =>
        docs$.map(docs => {
          const doc = docs.find(d => d.id === id);
          return doc
            ? {
                isCanvas$: new LiveData(doc.isCanvas),
                title$: new LiveData(doc.title),
                moveToTrash: () => patch(id, { trash: true }),
                setProperty: (key: 'isCanvas', value: boolean) =>
                  patch(id, { [key]: value }),
                setPrimaryMode: () => {},
              }
            : null;
        }),
    },
  };
  return { docs$, patch, service };
}

/** CanvasService over the real `folders` table schema and Yjs adapter. */
function setup() {
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => new YDoc({ guid }),
    })
  );
  const folders = Object.assign(db.folders, {
    isLoading$: new LiveData(false),
  });
  const docs = createDocs();

  const framework = new Framework();
  const FakeDb = createIdentifier<object>('FakeWorkspaceDB');
  const FakeDocs = createIdentifier<object>('FakeDocs');
  framework
    .impl(FakeDb, { db: { folders } })
    .impl(FakeDocs, docs.service)
    .store(FolderStore, [FakeDb as never])
    .service(CanvasService, [FakeDocs as never, FolderStore]);
  const provider = framework.provider();
  const canvases = provider.get(CanvasService);
  return { ...docs, canvases, folders, store: provider.get(FolderStore) };
}

const show = (node: CanvasFolder): string =>
  node.children
    .map(entry =>
      entry.type === 'canvas' ? entry.docId : `${entry.name}[${show(entry)}]`
    )
    .join(', ');

describe('CanvasService', () => {
  test('creates the Canvas folder on first use, and only once', () => {
    const { canvases, folders } = setup();
    expect(folders.find()).toEqual([]);

    canvases.createCanvas({ title: 'one' });
    canvases.createCanvas({ title: 'two' });

    expect(folders.find({ type: 'folder' })).toMatchObject([
      { id: CANVAS_ROOT_ID, parentId: null, data: 'Canvas' },
    ]);
    expect(show(canvases.tree$.value)).toBe('two, one');
  });

  test('creates canvases and folders inside folders', () => {
    const { canvases, docs$ } = setup();
    const work = canvases.createFolder('Work');
    const deep = canvases.createFolder('Deep', work);
    canvases.createCanvas({ title: 'sketch', folderId: deep });
    canvases.createCanvas({ title: 'plan', folderId: work });

    expect(show(canvases.tree$.value)).toBe('Work[plan, Deep[sketch]]');
    expect(docs$.value.every(d => d.isCanvas)).toBe(true);
  });

  test('renames a folder, but never to a blank name', () => {
    const { canvases } = setup();
    const work = canvases.createFolder('Work');
    canvases.renameFolder(work, ' Plans ');
    expect(show(canvases.tree$.value)).toBe('Plans[]');
    canvases.renameFolder(work, '  ');
    expect(show(canvases.tree$.value)).toBe('Plans[]');
  });

  test('uses the top level when the folder is gone', () => {
    const { canvases } = setup();
    canvases.createCanvas({ title: 'one', folderId: 'deleted' });
    canvases.createFolder('Work', 'deleted');
    expect(show(canvases.tree$.value)).toBe('Work[], one');
  });

  test('does not list docs that are not canvases', () => {
    const { canvases, service } = setup();
    const { id } = service.createDoc({ title: 'a doc' });
    expect(canvases.isCanvas(id)).toBe(false);
    expect(show(canvases.tree$.value)).toBe('');
  });

  test('lists an imported doc once it is made a canvas', () => {
    const { canvases, service } = setup();
    canvases.createCanvas({ title: 'one' });
    service.createDoc({ title: 'imported' });
    canvases.addCanvas('imported');
    expect(show(canvases.tree$.value)).toBe('imported, one');
  });

  test('moves a canvas and removes its other links', () => {
    const { canvases, folders, store } = setup();
    const a = canvases.createFolder('A');
    const b = canvases.createFolder('B');
    canvases.createCanvas({ title: 'plan', folderId: a });
    store.createLink(b, 'doc', 'plan', 'x'); // the same move on another device

    canvases.moveCanvas('plan', null);

    expect(show(canvases.tree$.value)).toBe('plan, B[], A[]');
    expect(folders.find({ type: 'doc', data: 'plan' })).toHaveLength(1);
  });

  test('keeps a link the user made in a docs folder', () => {
    const { canvases, folders, store } = setup();
    const docsFolder = store.createFolder(null, 'Docs', 'a');
    canvases.createCanvas({ title: 'plan' });
    store.createLink(docsFolder, 'doc', 'plan', 'a');

    canvases.moveCanvas('plan', canvases.createFolder('Work'));

    expect(show(canvases.tree$.value)).toBe('Work[plan]');
    expect(folders.find({ parentId: docsFolder })).toHaveLength(1);
  });

  test('moves next to a given sibling', () => {
    const { canvases, folders } = setup();
    for (const title of ['c', 'b', 'a']) canvases.createCanvas({ title });
    const rowOf = (docId: string) => folders.find({ data: docId })[0].id;

    canvases.moveCanvas('a', null, { at: 'after', nodeId: rowOf('b') });
    expect(show(canvases.tree$.value)).toBe('b, a, c');
    canvases.moveCanvas('c', null, { at: 'before', nodeId: rowOf('a') });
    expect(show(canvases.tree$.value)).toBe('b, c, a');
    canvases.moveCanvas('b', null, { at: 'after' });
    expect(show(canvases.tree$.value)).toBe('c, a, b');
  });

  test('CA8 moves several canvases in the order they have, not as selected', () => {
    const { canvases, patch } = setup();
    const work = canvases.createFolder('Work');
    canvases.createCanvas({ title: 'old', folderId: work });
    for (const title of ['four', 'three', 'two', 'one']) {
      canvases.createCanvas({ title });
    }
    // Another device deletes one while the menu is open.
    patch('two', { trash: true });

    canvases.moveCanvases(['three', 'two', 'one'], work);
    expect(show(canvases.tree$.value)).toBe('four, Work[one, three, old]');
  });

  test('never puts a folder inside itself', () => {
    const { canvases } = setup();
    const outer = canvases.createFolder('Outer');
    const inner = canvases.createFolder('Inner', outer);
    expect(canvases.canMoveFolder(outer, outer)).toBe(false);
    expect(canvases.canMoveFolder(outer, inner)).toBe(false);
    expect(canvases.canMoveFolder(inner, null)).toBe(true);

    canvases.moveFolder(outer, inner);
    expect(show(canvases.tree$.value)).toBe('Outer[Inner[]]');
    canvases.moveFolder(inner, null);
    expect(show(canvases.tree$.value)).toBe('Inner[], Outer[]');
  });

  test('puts a copy right after the original', async () => {
    const { canvases, docs$ } = setup();
    const work = canvases.createFolder('Work');
    canvases.createCanvas({ title: 'last', folderId: work });
    canvases.createCanvas({ title: 'plan', folderId: work });

    const copy = await canvases.duplicateCanvas('plan');
    expect(show(canvases.tree$.value)).toBe(`Work[plan, ${copy}, last]`);
    expect(docs$.value.find(d => d.id === copy)?.title).toBe('plan(1)');
  });

  test('a copy of an untitled canvas stays untitled', async () => {
    const { canvases, docs$ } = setup();
    const copy = await canvases.duplicateCanvas(canvases.createCanvas().id);
    expect(docs$.value.find(d => d.id === copy)?.title).toBe('');
  });

  test('shows a canvas in its folder again after it is restored', () => {
    const { canvases, patch } = setup();
    const work = canvases.createFolder('Work');
    canvases.createCanvas({ title: 'plan', folderId: work });
    patch('plan', { trash: true });
    expect(show(canvases.tree$.value)).toBe('Work[]');
    patch('plan', { trash: false });
    expect(show(canvases.tree$.value)).toBe('Work[plan]');
  });

  test('trashes a folder with the canvases it shows, and nothing else', async () => {
    const { canvases, docs$, folders, patch, service, store } = setup();
    const a = canvases.createFolder('A');
    const b = canvases.createFolder('B');
    const sub = canvases.createFolder('Sub', b);
    canvases.createCanvas({ title: 'in-sub', folderId: sub });
    canvases.createCanvas({ title: 'in-a', folderId: a });
    canvases.createCanvas({ title: 'was-trashed', folderId: b });
    patch('was-trashed', { trash: true });
    service.createDoc({ title: 'a-doc' });
    canvases.moveFolder(b, null, { at: 'after' });
    store.createLink(b, 'doc', 'in-a', 'x'); // a second link; A shows it
    store.createLink(b, 'doc', 'a-doc', 'y'); // put there by an older version

    await canvases.trashFolder(b);

    expect(show(canvases.tree$.value)).toBe('A[in-a]');
    const trashed = docs$.value.filter(d => d.trash).map(d => d.id);
    expect(trashed.sort()).toEqual(['in-sub', 'was-trashed']);

    const [record] = folders.find({ type: 'trashed-folder' });
    expect(store.restoreTrashedFolder(record.id)).toEqual(['in-sub']);
    patch('in-sub', { trash: false });
    expect(show(canvases.tree$.value)).toBe('A[in-a], B[Sub[in-sub]]');
  });

  test('a restored folder leaves a canvas where it was moved to', async () => {
    const { canvases, folders, patch, store } = setup();
    const old = canvases.createFolder('Old');
    const chosen = canvases.createFolder('Chosen');
    canvases.createCanvas({ title: 'plan', folderId: old });
    await canvases.trashFolder(old);
    patch('plan', { trash: false });
    canvases.moveCanvas('plan', chosen);

    const [record] = folders.find({ type: 'trashed-folder' });
    store.restoreTrashedFolder(record.id);
    expect(show(canvases.tree$.value)).toBe('Chosen[plan], Old[]');
  });

  test('a folder from a cycle comes back from Trash into Canvas', () => {
    const { canvases, folders, store } = setup();
    const work = canvases.createFolder('Work');
    const home = canvases.createFolder('Home');
    canvases.createCanvas({ title: 'plan', folderId: work });
    // What two devices leave behind after moving them into each other.
    folders.update(work, { parentId: home });
    folders.update(home, { parentId: work });
    const [shown] = canvases.tree$.value.children;
    if (shown.type !== 'folder') throw new Error('no folder shown');

    store.restoreTrashedFolder(store.trashFolder(shown.id, []));
    expect(folders.get(shown.id)?.parentId).toBe('atlas:canvas');
    expect(canvasIdsIn(canvases.tree$.value)).toEqual(['plan']);
  });
});
