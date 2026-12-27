// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { shiftLocalIsoDate, toLocalIsoDate } from '@tessera/core';
import { afterEach, beforeEach, expect, it } from 'vitest';

import type { WorkspaceScope } from '../services/workspaceScopes';
import { useTodosModel } from './useTodosModel';
import { TodosProvider } from './useTodosSync';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const both = [
  { id: 'wsA', name: 'Work' },
  { id: 'wsB', name: 'Home' },
];
const wait = (ms: number) =>
  act(() => new Promise<void>(r => setTimeout(r, ms)));

it('an empty workspace is empty, a deleted one falls back to All', async () => {
  const { result, rerender } = renderHook(
    ({ directory }: { directory: WorkspaceScope[] }) =>
      useTodosModel({ directory, dark: false, isActive: true }),
    { wrapper: TodosProvider, initialProps: { directory: both } }
  );
  await wait(500);
  const model = () => result.current;
  act(() => {
    model().setPrefs(p => ({
      ...p,
      activeWorkspaceId: 'wsB',
      autoCarryForwardTodos: false,
    }));
    model().commitNewItem({ title: 'Work todo', workspaceId: 'wsA' });
  });
  await wait(50);
  const today = toLocalIsoDate(Date.now());
  act(() =>
    model().setSnapshot(s => ({
      ...s,
      items: s.items.map(i => ({
        ...i,
        dueDate: shiftLocalIsoDate(today, -1),
      })),
      sessions: [
        { id: 's', itemId: s.items[0]!.id, workspaceId: 'wsA' },
      ] as never,
    }))
  );
  await wait(50);
  expect(model().workspaceItems).toEqual([]);
  expect(model().filteredItems).toEqual([]);
  expect(model().overdueItems).toEqual([]);
  expect(model().workspaceSessions).toEqual([]);
  expect(model().buildItemObject({ title: 'new' }).workspaceId).toBe('wsB');

  // Home is deleted: All shows, and its actions work on what is shown.
  rerender({ directory: both.slice(0, 1) });
  await wait(50);
  expect(model().workspaceItems.map(i => i.title)).toEqual(['Work todo']);
  expect(model().workspaceSessions).toHaveLength(1);
  expect(model().buildItemObject({ title: 'new' }).workspaceId).toBe('wsA');
  expect(model().overdueItems).toHaveLength(1);
  act(() => model().handleRollOverOverdue());
  await wait(50);
  expect(model().workspaceItems[0]!.dueDate).toBe(today);
}, 20_000);
