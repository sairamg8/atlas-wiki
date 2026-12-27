import { describe, expect, test } from 'vitest';

import { CANVAS_ROOT_ID } from '../../organize/constants';
import {
  buildCanvasTree,
  type CanvasFolder,
  canvasFolderPath,
  canvasIdsIn,
  type CanvasRow,
  findCanvas,
} from '../tree';

const folder = (
  id: string,
  parentId: string | null,
  index: string
): CanvasRow => ({ id, parentId, type: 'folder', data: `name ${id}`, index });

const link = (
  id: string,
  parentId: string,
  docId: string,
  index: string,
  type = 'doc'
): CanvasRow => ({ id, parentId, type, data: docId, index });

const ROOT = folder(CANVAS_ROOT_ID, null, 'a');

/** The tree as text: "folder[canvas, canvas], canvas". */
const show = (node: CanvasFolder): string =>
  node.children
    .map(entry =>
      entry.type === 'canvas' ? entry.docId : `${entry.id}[${show(entry)}]`
    )
    .join(', ');

describe('buildCanvasTree', () => {
  test('nests folders and sorts every level by index', () => {
    const rows = [
      ROOT,
      link('l2', 'work', 'plan', 'b'),
      folder('work', CANVAS_ROOT_ID, 'b'),
      folder('deep', 'work', 'a'),
      link('l3', 'deep', 'sketch', 'a'),
      link('l1', CANVAS_ROOT_ID, 'ideas', 'a'),
    ];
    const tree = buildCanvasTree(rows, ['plan', 'sketch', 'ideas']);
    expect(show(tree)).toBe('ideas, work[deep[sketch], plan]');
    expect(tree.children[1]).toMatchObject({ id: 'work', name: 'name work' });
  });

  test('puts canvases no folder holds at the end of the top level', () => {
    const rows = [ROOT, folder('work', CANVAS_ROOT_ID, 'a')];
    const tree = buildCanvasTree(rows, ['new', 'old']);
    expect(show(tree)).toBe('work[], new, old');
    expect(findCanvas(tree, 'new')?.item.nodeId).toBeNull();
  });

  test('shows folders that two devices moved into each other', () => {
    const rows = [
      ROOT,
      folder('work', 'home', 'a'),
      folder('home', 'work', 'a'),
      folder('sub', 'home', 'b'),
      link('l1', 'work', 'plan', 'b'),
      link('l2', 'sub', 'sketch', 'a'),
    ];
    const ids = ['plan', 'sketch', 'loose'];
    const shown = 'home[work[plan], sub[sketch]], loose';
    expect(show(buildCanvasTree(rows, ids))).toBe(shown);
    // The other device may hold the rows in another order.
    expect(show(buildCanvasTree([...rows].reverse(), ids))).toBe(shown);
  });

  test('leaves out folders in Trash and cycles without a canvas', () => {
    const rows = [
      ROOT,
      { ...folder('record', 'atlas:trash', 'a'), type: 'trashed-folder' },
      folder('trashed', 'record', 'a'),
      link('l1', 'trashed', 'plan', 'a'),
      // From the docs' Folders, which share this table.
      folder('docs-a', 'docs-b', 'a'),
      folder('docs-b', 'docs-a', 'a'),
      link('l2', 'docs-a', 'a-doc', 'b'),
    ];
    expect(show(buildCanvasTree(rows, ['plan']))).toBe('plan');
  });

  test('works before the Canvas folder exists', () => {
    expect(show(buildCanvasTree([], ['one']))).toBe('one');
  });

  test('shows a canvas with two links once, at the first one', () => {
    const rows = [
      ROOT,
      folder('a', CANVAS_ROOT_ID, 'a'),
      folder('b', CANVAS_ROOT_ID, 'b'),
      link('second', 'b', 'plan', 'a'),
      link('first', 'a', 'plan', 'a'),
    ];
    const tree = buildCanvasTree(rows, ['plan']);
    expect(show(tree)).toBe('a[plan], b[]');
    expect(findCanvas(tree, 'plan')?.item.nodeId).toBe('first');
  });

  test('leaves out trashed canvases, docs and links to other things', () => {
    const rows = [
      ROOT,
      link('l1', CANVAS_ROOT_ID, 'trashed', 'a'),
      link('l2', CANVAS_ROOT_ID, 'a-doc', 'b'),
      link('l3', CANVAS_ROOT_ID, 'live', 'c', 'tag'),
      link('l4', CANVAS_ROOT_ID, 'live', 'd'),
    ];
    const tree = buildCanvasTree(rows, ['live']);
    expect(tree.children).toEqual([
      { type: 'canvas', nodeId: 'l4', docId: 'live' },
    ]);
  });

  test('lists the canvases of a missing or trashed folder at the top', () => {
    const rows = [
      ROOT,
      link('l1', 'deleted-folder', 'one', 'a'),
      folder('trashed', 'trash-record', 'a'),
      link('l2', 'trashed', 'two', 'a'),
    ];
    expect(show(buildCanvasTree(rows, ['one', 'two']))).toBe('one, two');
  });

  test('ignores folders outside the Canvas section', () => {
    const rows = [
      ROOT,
      folder('docs-folder', null, 'a'),
      link('l1', 'docs-folder', 'plan', 'a'),
    ];
    expect(show(buildCanvasTree(rows, ['plan']))).toBe('plan');
  });
});

describe('reading the tree', () => {
  const tree = buildCanvasTree(
    [
      ROOT,
      folder('work', CANVAS_ROOT_ID, 'a'),
      folder('deep', 'work', 'a'),
      link('l1', 'deep', 'sketch', 'a'),
      link('l2', 'work', 'plan', 'b'),
    ],
    ['sketch', 'plan', 'loose']
  );

  test('canvasFolderPath goes from the top level down', () => {
    const ids = (id: string) => canvasFolderPath(tree, id)?.map(f => f.id);
    expect(ids('deep')).toEqual([CANVAS_ROOT_ID, 'work', 'deep']);
    expect(ids(CANVAS_ROOT_ID)).toEqual([CANVAS_ROOT_ID]);
    expect(ids('gone')).toBeUndefined();
  });

  test('findCanvas returns the folder that shows it', () => {
    expect(findCanvas(tree, 'sketch')?.folder.id).toBe('deep');
    expect(findCanvas(tree, 'loose')?.folder.id).toBe(CANVAS_ROOT_ID);
    expect(findCanvas(tree, 'a-doc')).toBeNull();
  });

  test('canvasIdsIn includes subfolders', () => {
    const work = canvasFolderPath(tree, 'work')?.at(-1) as CanvasFolder;
    expect(canvasIdsIn(work)).toEqual(['sketch', 'plan']);
    expect(canvasIdsIn(tree)).toEqual(['sketch', 'plan', 'loose']);
  });
});
