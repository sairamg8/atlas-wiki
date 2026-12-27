import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as string[],
  items: [] as { label?: string; click?: () => void }[],
}));
vi.mock('electron', () => ({
  Menu: {
    buildFromTemplate: (items: typeof h.items) => {
      h.items = items;
      return { popup: () => {}, on: () => {} };
    },
  },
}));
vi.mock('../../src/main/logger', () => ({ logger: console }));
vi.mock('../../src/main/windows-manager/tab-views', () => {
  const log = (name: string) => async (id: string) => {
    h.calls.push(`${name} ${id}`);
  };
  const tab = (id: string, pinned = false) => ({ id, pinned, views: [{}] });
  return {
    showTab: log('show'),
    closeTab: log('close'),
    WebContentViewsManager: {
      instance: {
        loadTab: log('load'),
        tabAction$: { subscribe: () => ({ unsubscribe: () => {} }) },
        tabViewsMeta: {
          activeWorkbenchId: 'a',
          workbenches: [tab('a'), tab('b'), tab('c', true), tab('d')],
        },
      },
    },
  };
});

import { showTabContextMenu } from '../../src/main/windows-manager/context-menu';

async function choose(label: string) {
  void showTabContextMenu('b', 0);
  h.items.find(item => item.label === label)!.click!();
  await new Promise(resolve => setTimeout(resolve));
  return h.calls;
}
beforeEach(() => {
  h.calls = [];
});

it('reloads the tab that was clicked, not the one on screen', async () => {
  expect(await choose('Refresh tab')).toEqual(['load b']);
});

it('shows the tab that stays, then closes the others but no pinned one', async () => {
  expect(await choose('Close other tabs')).toEqual([
    'show b',
    'close a',
    'close d',
  ]);
});
