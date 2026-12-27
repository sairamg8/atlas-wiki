import {
  createIdentifier,
  createORMClient,
  Framework,
  YjsDBAdapter,
} from '@toeverything/infra';
import { describe, expect, test } from 'vitest';
import { applyUpdate, Doc as YDoc, encodeStateAsUpdate } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../../db/schema';
import { FolderNode } from '../entities/folder-node';
import { FolderTree } from '../entities/folder-tree';
import { findLoopHead } from '../loops';
import { FolderStore } from '../stores/folder';

/** One device: the real tables, store and folder tree. */
function device() {
  const tables = new Map<string, YDoc>();
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => {
        const doc = tables.get(guid) ?? new YDoc({ guid });
        tables.set(guid, doc);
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
  const tree = provider.createEntity(FolderTree);
  const show = (node: FolderNode): string =>
    node.sortedChildren$.value
      .map(child =>
        child.type$.value === 'folder'
          ? `${child.name$.value}[${show(child)}]`
          : child.data$.value
      )
      .join(', ');
  const at = (id: string) => {
    const node = tree.folderNode$(id).value;
    if (!node) throw new Error(`${id} is not shown`);
    return node;
  };
  const store = provider.get(FolderStore);
  return { db, tables, tree, store, at, show: () => show(tree.rootFolder) };
}

function sync(a: ReturnType<typeof device>, b: ReturnType<typeof device>) {
  for (const { db } of [a, b]) {
    db.folders.find();
    db.docProperties.find();
  }
  for (const [guid, doc] of a.tables) {
    const other = b.tables.get(guid) as YDoc;
    applyUpdate(other, encodeStateAsUpdate(doc));
    applyUpdate(doc, encodeStateAsUpdate(other));
  }
}

/** Folders a, b, c, ... each moved into the next one, the last into the first. */
function loop(size: number) {
  const d = device();
  const ids = 'abcde'.slice(0, size).split('');
  ids.forEach((id, i) =>
    d.db.folders.create({
      id,
      parentId: ids[(i + 1) % size],
      type: 'folder',
      data: id.toUpperCase(),
      index: `a${i}`,
    })
  );
  ids.forEach(id => d.store.createLink(id, 'doc', `doc-${id}`, 'a9'));
  return d;
}

describe('folders that two devices moved into each other', () => {
  test('both devices show the same tree, live', () => {
    const [a, b] = [device(), device()];
    const work = a.store.createFolder(null, 'Work', 'a0');
    const ideas = a.store.createFolder(null, 'Ideas', 'a1');
    a.store.createLink(work, 'doc', 'plan', 'a0');
    sync(a, b);
    const seen: string[][] = [];
    const subscription = a.tree.rootFolder.sortedChildren$.subscribe(nodes =>
      seen.push(nodes.map(node => node.name$.value))
    );

    a.at(ideas).moveHere(work, 'a5');
    b.at(work).moveHere(ideas, 'a5');
    sync(a, b);

    const shown = work < ideas ? 'Work[plan, Ideas[]]' : 'Ideas[Work[plan]]';
    expect(a.show()).toBe(shown);
    expect(b.show()).toBe(shown);
    expect(seen.at(-1)).toEqual([work < ideas ? 'Work' : 'Ideas']);
    subscription.unsubscribe();
  });

  test('shows a loop of three, and a folder that is its own parent', () => {
    expect(loop(3).show()).toBe('A[C[B[doc-b], doc-c], doc-a]');
    expect(loop(1).show()).toBe('A[doc-a]');
  });

  test('a folder below a loop is not taken for its head', () => {
    const parents: Record<string, string> = { below: 'x', x: 'y', y: 'x' };
    expect(findLoopHead('below', id => parents[id])).toBe('x');
    expect(findLoopHead('y', id => parents[id])).toBe('x');
    expect(findLoopHead('alone', id => parents[id])).toBeNull();
  });

  test('either folder can be moved without the other', () => {
    const inner = loop(2);
    const other = inner.store.createFolder(null, 'Other', 'a5');
    inner.at(other).moveHere('b', 'a0');
    expect(inner.show()).toBe('A[doc-a], Other[B[doc-b]]');

    const outer = loop(2);
    const target = outer.store.createFolder(null, 'Other', 'a5');
    outer.at(target).moveHere('a', 'a0');
    expect(outer.show()).toBe('Other[A[B[doc-b], doc-a]]');
  });

  test('moves follow what is shown: not into itself, but within its parent', () => {
    const d = loop(3);
    // A[C[B]]
    expect(d.at('b').beChildOf('a')).toBe(true);
    expect(d.at('a').beChildOf('b')).toBe(false);
    expect(() => d.at('b').moveHere('a', 'a0')).toThrow();
    d.at('a').moveHere('b', 'a0');
    expect(d.show()).toBe('A[B[doc-b], C[doc-c], doc-a]');
  });

  test('either folder can be renamed', () => {
    const d = loop(2);
    d.at('a').rename('Top');
    d.at('b').rename('Inside');
    expect(d.show()).toBe('Top[Inside[doc-b], doc-a]');
  });

  test('Trash takes only the deleted folder, and Restore puts it back', () => {
    const d = loop(2);
    const before = d.show();
    expect(d.at('b').docIdsInside()).toEqual(['doc-b']);
    const inner = d.at('b').moveToTrash(['doc-b']);
    expect(d.show()).toBe('A[doc-a]');
    expect(d.store.restoreTrashedFolder(inner)).toEqual(['doc-b']);
    expect(d.show()).toBe(before);
  });

  test('deleting the outer folder takes the inner one along', () => {
    const d = loop(2);
    expect(d.at('a').docIdsInside().sort()).toEqual(['doc-a', 'doc-b']);
    const outer = d.at('a').moveToTrash([]);
    expect(d.show()).toBe('');
    d.store.restoreTrashedFolder(outer);
    // Back into Folders, not into the Canvas section.
    expect(d.show()).toBe('A[B[doc-b], doc-a]');
  });

  test('a subfolder below a loop comes back from Trash to its place', () => {
    const d = loop(2);
    const sub = d.at('b').createFolder('Sub', 'a0');
    const before = d.show();
    d.store.restoreTrashedFolder(d.at(sub).moveToTrash([]));
    expect(d.show()).toBe(before);
  });

  test('deleting the inner folder for good leaves the outer one', () => {
    const d = loop(2);
    d.at('b').delete();
    expect(d.show()).toBe('A[doc-a]');
  });

  test('leaves a loop of canvas folders to the Canvas section', () => {
    const d = loop(2);
    d.db.docProperties.create({ id: 'doc-a', isCanvas: true });
    expect(d.show()).not.toBe('');
    d.db.docProperties.create({ id: 'doc-b', isCanvas: true });
    expect(d.show()).toBe('');
  });
});

describe('a folder in Trash', () => {
  test('is not shown elsewhere until it is restored', () => {
    const d = device();
    const work = d.store.createFolder(null, 'Work', 'a0');
    const sub = d.store.createFolder(work, 'Sub', 'a0');
    // What Favourites asks for.
    const favourite$ = d.tree.folderNode$(work);
    const favouriteSub$ = d.tree.folderNode$(sub);
    const seen: boolean[] = [];
    const subscription = favouriteSub$.subscribe(node => seen.push(!!node));

    const record = d.at(work).moveToTrash([]);
    expect(favourite$.value).toBeNull();
    expect(favouriteSub$.value).toBeNull();

    d.store.restoreTrashedFolder(record);
    expect(favourite$.value?.name$.value).toBe('Work');
    expect(favouriteSub$.value?.name$.value).toBe('Sub');
    expect(seen).toEqual([true, false, true]);
    subscription.unsubscribe();
  });
});
