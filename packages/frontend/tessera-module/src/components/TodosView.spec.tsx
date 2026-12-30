// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { toLocalIsoDate, type TesseraItem } from '@tessera/core';
import { afterEach, expect, it, vi } from 'vitest';

import { TodosView } from './TodosView';

afterEach(cleanup);
const todo = (id: string, title: string) => ({
  id,
  key: id,
  title,
  tags: [],
  status: 'todo',
  dueDate: toLocalIsoDate(Date.now()),
  createdAt: 1,
});
const items = [
  todo('a', 'Milk'),
  todo('b', 'Bread'),
] as unknown as TesseraItem[];
const none = vi.fn();
const toggleToday = () =>
  fireEvent.click(
    screen.getByText('Today', { selector: '.todos-folder-head-left span' })
  );
const search = (value: string) =>
  fireEvent.change(screen.getByPlaceholderText(/Filter by title/), {
    target: { value },
  });

it('search opens a collapsed group and leaves it collapsed afterwards', () => {
  render(
    <TodosView
      items={items}
      overdueItems={[]}
      activeWorkspaceId="w"
      defaultWorkspaceId="w"
      activeFocus={null}
      autoCarryForward
      onRollOverOverdue={none}
      onCreateInline={none}
      onUpdateItem={none}
      onSelectItem={none}
      onStartFocus={none}
    />
  );
  toggleToday();
  expect(screen.queryByText('Milk')).toBeNull();
  fireEvent.click(screen.getByLabelText('Search todos'));
  search('milk');
  expect(screen.queryByText('Milk')).not.toBeNull();

  // It can be collapsed in the result, but the next search shows its match.
  toggleToday();
  expect(screen.queryByText('Milk')).toBeNull();
  search('bread');
  expect(screen.queryByText('Bread')).not.toBeNull();

  search('');
  expect(screen.queryByText('Milk')).toBeNull();
  toggleToday();
  expect(screen.queryByText('Milk')).not.toBeNull();
});

it('a double click on a circle completes this todo and not the next one', () => {
  const update = vi.fn();
  render(
    <TodosView
      items={items}
      overdueItems={[]}
      activeWorkspaceId="w"
      defaultWorkspaceId="w"
      activeFocus={null}
      autoCarryForward
      onRollOverOverdue={none}
      onCreateInline={none}
      onUpdateItem={update}
      onSelectItem={none}
      onStartFocus={none}
    />
  );
  // The completed todo moves down, so the second click lands on the next one.
  fireEvent.click(screen.getByLabelText('Complete Milk'), { detail: 1 });
  fireEvent.click(screen.getByLabelText('Complete Bread'), { detail: 2 });
  expect(update.mock.calls).toEqual([['a', { status: 'done' }]]);
});
