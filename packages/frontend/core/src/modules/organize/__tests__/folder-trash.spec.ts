import { createIdentifier, Framework } from '@toeverything/infra';
import { describe, expect, test } from 'vitest';

import {
  CANVAS_ROOT_ID,
  TRASH_PARENT_ID,
  TRASHED_FOLDER_TYPE,
} from '../constants';
import { FolderStore } from '../stores/folder';

type Row = {
  id: string;
  parentId: string | null;
  type: string;
  data: string;
  index: string;
};

/** In-memory stand-in for the `folders` table the store uses. */
function createStore() {
  const rows = new Map<string, Row>();
  let seq = 0;
  const folders = {
    get: (id: string) => rows.get(id) ?? null,
    find: (q: { parentId: string | null }) =>
      [...rows.values()].filter(r => r.parentId === q.parentId),
    create: (r: Omit<Row, 'id'> & { id?: string }) => {
      const row = { ...r, id: r.id ?? `n${++seq}` } as Row;
      rows.set(row.id, row);
      return row;
    },
    update: (id: string, patch: Partial<Row>) => {
      const row = rows.get(id);
      if (row) rows.set(id, { ...row, ...patch });
    },
    delete: (id: string) => rows.delete(id),
  };
  const framework = new Framework();
  const FakeDb = createIdentifier<{ db: { folders: typeof folders } }>(
    'FakeWorkspaceDB'
  );
  framework.store(FolderStore, [FakeDb as never]);
  framework.impl(FakeDb, { db: { folders } });
  const store = framework.provider().get(FolderStore);
  return { store, rows };
}

function tree() {
  const { store, rows } = createStore();
  const top = store.createFolder(null, 'Projects', 'a');
  const sub = store.createFolder(top, 'Sub', 'a');
  store.createLink(top, 'doc', 'doc-1', 'b');
  store.createLink(sub, 'doc', 'doc-2', 'a');
  return { store, rows, top, sub };
}

describe('folder trash', () => {
  test('trashFolder keeps the subtree and hides it from the top level', () => {
    const { store, rows, top } = tree();
    const wrapperId = store.trashFolder(top, ['doc-1', 'doc-2']);

    expect([...rows.values()].filter(r => r.parentId === null)).toEqual([]);
    expect(rows.get(top)?.parentId).toBe(wrapperId);
    const wrapper = rows.get(wrapperId);
    expect(wrapper?.parentId).toBe(TRASH_PARENT_ID);
    expect(wrapper?.type).toBe(TRASHED_FOLDER_TYPE);
    expect(JSON.parse(wrapper?.data ?? '{}')).toMatchObject({
      parentId: null,
      index: 'a',
      docIds: ['doc-1', 'doc-2'],
    });
    expect(store.trashedFolderRoot(wrapperId)?.id).toBe(top);
    expect(store.docIdsInFolder(top).sort()).toEqual(['doc-1', 'doc-2']);
  });

  test('restore puts the folder back where it was', () => {
    const { store, rows, top } = tree();
    const wrapperId = store.trashFolder(top, ['doc-1']);
    expect(store.restoreTrashedFolder(wrapperId)).toEqual(['doc-1']);
    expect(rows.get(top)?.parentId).toBeNull();
    expect(rows.get(top)?.index).toBe('a');
    expect(rows.has(wrapperId)).toBe(false);
  });

  test('restore goes to the top level when the old parent is in Trash', () => {
    const { store, rows, top, sub } = tree();
    const subWrapper = store.trashFolder(sub, ['doc-2']);
    store.trashFolder(top, ['doc-1']);
    store.restoreTrashedFolder(subWrapper);
    expect(rows.get(sub)?.parentId).toBeNull();
  });

  test('restore goes to the top level when the old parent is gone', () => {
    const { store, rows, top, sub } = tree();
    const subWrapper = store.trashFolder(sub, []);
    store.removeFolder(top);
    store.restoreTrashedFolder(subWrapper);
    expect(rows.get(sub)?.parentId).toBeNull();
  });

  test('deleteTrashedFolder removes everything and returns its docs', () => {
    const { store, rows, top } = tree();
    const wrapperId = store.trashFolder(top, ['doc-1', 'doc-2']);
    expect(store.deleteTrashedFolder(wrapperId).sort()).toEqual([
      'doc-1',
      'doc-2',
    ]);
    expect(rows.size).toBe(0);
  });

  test('a canvas folder never restores into the docs folders', () => {
    const { store, rows } = createStore();
    const canvasRoot = store.ensureCanvasRoot();
    const outer = store.createFolder(canvasRoot, 'Outer', 'a');
    const inner = store.createFolder(outer, 'Inner', 'a');
    const wrapperId = store.trashFolder(inner, []);
    expect(JSON.parse(rows.get(wrapperId)?.data ?? '{}').inCanvas).toBe(true);
    store.removeFolder(outer);

    store.restoreTrashedFolder(wrapperId);
    expect(rows.get(inner)?.parentId).toBe(CANVAS_ROOT_ID);
  });

  test('a docs folder is not marked as a canvas folder', () => {
    const { store, rows, top } = tree();
    const wrapperId = store.trashFolder(top, []);
    expect(rows.get(wrapperId)?.data).not.toContain('inCanvas');
  });

  test('only folders can be trashed', () => {
    const { store, rows } = tree();
    const link = [...rows.values()].find(r => r.type === 'doc');
    expect(() => store.trashFolder(link?.id ?? '', [])).toThrow();
  });
});
