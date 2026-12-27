import type { DropTargetTreeInstruction } from '@affine/component';
import type { CanvasFolder, CanvasItem } from '@affine/core/modules/canvas';
import { describe, expect, test } from 'vitest';

import { canvasDropDestination } from '../drop-destination';

const folder = (id: string): CanvasFolder => ({
  type: 'folder',
  id,
  name: id,
  children: [],
});
const canvas = (nodeId: string | null): CanvasItem => ({
  type: 'canvas',
  nodeId,
  docId: 'plan',
});

const at = (
  type: 'make-child' | 'reorder-above' | 'reorder-below'
): DropTargetTreeInstruction => ({ type, currentLevel: 0, indentPerLevel: 20 });
const outTo = (
  desiredLevel: number,
  currentLevel: number
): DropTargetTreeInstruction => ({
  type: 'reparent',
  currentLevel,
  desiredLevel,
  indentPerLevel: 20,
});

const top = folder('top');
const work = folder('work');
const deep = folder('deep');

describe('canvasDropDestination', () => {
  test('onto a folder: first inside it', () => {
    expect(canvasDropDestination(work, [top], at('make-child'))).toEqual({
      folderId: 'work',
      position: { at: 'before' },
    });
  });

  test('onto a canvas: nowhere', () => {
    expect(
      canvasDropDestination(canvas('l1'), [top], at('make-child'))
    ).toBeNull();
  });

  test('above or below a row: next to it in the same folder', () => {
    expect(
      canvasDropDestination(canvas('l1'), [top, work], at('reorder-above'))
    ).toEqual({ folderId: 'work', position: { at: 'before', nodeId: 'l1' } });
    expect(
      canvasDropDestination(deep, [top, work], at('reorder-below'))
    ).toEqual({ folderId: 'work', position: { at: 'after', nodeId: 'deep' } });
  });

  test('next to a canvas no folder holds: end of the filed items', () => {
    for (const type of ['reorder-above', 'reorder-below'] as const) {
      expect(canvasDropDestination(canvas(null), [top], at(type))).toEqual({
        folderId: 'top',
        position: { at: 'after', nodeId: null },
      });
    }
  });

  test('dragged out to the left: below the folder at that level', () => {
    const row = canvas('l1');
    const path = [top, work, deep]; // the row is at level 2
    expect(canvasDropDestination(row, path, outTo(1, 2))).toEqual({
      folderId: 'work',
      position: { at: 'after', nodeId: 'deep' },
    });
    expect(canvasDropDestination(row, path, outTo(0, 2))).toEqual({
      folderId: 'top',
      position: { at: 'after', nodeId: 'work' },
    });
  });

  test('dragged out inside the sidebar, one level deeper', () => {
    const row = canvas('l1');
    const path = [top, work, deep]; // level 3 there: "Canvases" is level 0
    expect(canvasDropDestination(row, path, outTo(2, 3))).toEqual({
      folderId: 'work',
      position: { at: 'after', nodeId: 'deep' },
    });
    expect(canvasDropDestination(row, path, outTo(1, 3))).toEqual({
      folderId: 'top',
      position: { at: 'after', nodeId: 'work' },
    });
    // Next to "Canvases" itself is a place for docs folders.
    expect(canvasDropDestination(row, path, outTo(0, 3))).toBeNull();
  });

  test('onto the row of the top level: first inside it, never beside it', () => {
    expect(canvasDropDestination(top, [], at('make-child'))).toEqual({
      folderId: 'top',
      position: { at: 'before' },
    });
    expect(canvasDropDestination(top, [], at('reorder-below'))).toBeNull();
  });

  test('a blocked or missing instruction: nowhere', () => {
    const blocked: DropTargetTreeInstruction = {
      type: 'instruction-blocked',
      desired: { type: 'make-child', currentLevel: 0, indentPerLevel: 20 },
    };
    expect(canvasDropDestination(work, [top], blocked)).toBeNull();
    expect(canvasDropDestination(work, [top], null)).toBeNull();
  });
});
