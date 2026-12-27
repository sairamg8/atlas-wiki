// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react';
import { LiveData } from '@toeverything/infra';
import { afterEach, expect, test, vi } from 'vitest';

const view = vi.hoisted(() => ({ active: true }));
vi.mock('@affine/core/modules/workbench', () => ({
  useIsActiveView: () => view.active,
}));

import type { DocExplorerContextType } from './context';
import { useSelectAllDocsShortcut } from './use-select-all-shortcut';

const list = (...groups: string[][]) =>
  ({
    groups$: new LiveData(
      groups.map((items, i) => ({ key: String(i), items }))
    ),
    selectedDocIds$: new LiveData<string[]>([]),
    selectMode$: new LiveData(false),
  }) as unknown as DocExplorerContextType;

const mount = (context: DocExplorerContextType, active: boolean) => {
  view.active = active;
  renderHook(() => useSelectAllDocsShortcut(context));
};
const pressSelectAll = () =>
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'a',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    })
  );

afterEach(cleanup);

test('selects the list on the active side of a split view', () => {
  const left = list(['canvas-1', 'canvas-2']);
  const right = list(['doc-1']);
  mount(left, false);
  mount(right, true);
  pressSelectAll();
  expect(right.selectedDocIds$.value).toEqual(['doc-1']);
  expect(left.selectedDocIds$.value).toEqual([]);
  expect(left.selectMode$?.value).toBe(false);
});

test('counts a doc in two groups once', () => {
  const context = list(['doc-1', 'doc-2'], ['doc-1']);
  mount(context, true);
  pressSelectAll();
  expect(context.selectedDocIds$.value).toEqual(['doc-1', 'doc-2']);
});
