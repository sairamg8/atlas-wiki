import { LiveData } from '@toeverything/infra';
import { expect, test } from 'vitest';

import { updateExplorerGroups } from './update-groups';

type Groups = { key: string; items: string[] }[];

const list = (groups: Groups, selected: string[], anchor: string | null) => ({
  groups$: new LiveData(groups),
  selectedDocIds$: new LiveData(selected),
  prevCheckAnchorId$: new LiveData(anchor),
});

test('keeps only the selected docs that are still listed', () => {
  const context = list(
    [{ key: '', items: ['a', 'b', 'c'] }],
    ['a', 'b', 'c'],
    '||b'
  );
  updateExplorerGroups(context, [{ key: '', items: ['c', 'b'] }]);
  expect(context.groups$.value).toEqual([{ key: '', items: ['c', 'b'] }]);
  expect(context.selectedDocIds$.value).toEqual(['b', 'c']);
  expect(context.prevCheckAnchorId$.value).toBeNull();
});

test('a refresh that lists the same docs changes nothing', () => {
  const context = list([{ key: 'x', items: ['a', 'b'] }], ['b'], 'x||b');
  const emitted: string[][] = [];
  context.selectedDocIds$.subscribe(ids => emitted.push(ids));
  updateExplorerGroups(context, [
    { key: 'new', items: ['c'] },
    { key: 'x', items: ['b', 'a'] },
  ]);
  expect(emitted).toEqual([['b']]);
  expect(context.prevCheckAnchorId$.value).toBe('x||b');
});

test('drops an anchor that is not listed, selected or not', () => {
  const left = list([{ key: '', items: ['a', 'b'] }], ['a'], '||b');
  updateExplorerGroups(left, [{ key: '', items: ['a'] }]);
  expect(left.selectedDocIds$.value).toEqual(['a']);
  expect(left.prevCheckAnchorId$.value).toBeNull();

  // Grouped in another way, the same doc has another place.
  const regrouped = list([{ key: 'x', items: ['a', 'b'] }], ['b'], 'x||b');
  updateExplorerGroups(regrouped, [{ key: 'y', items: ['a', 'b'] }]);
  expect(regrouped.selectedDocIds$.value).toEqual(['b']);
  expect(regrouped.prevCheckAnchorId$.value).toBeNull();
});
