// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { ItemDraftInput } from '../hooks/useItemCreation';
import { TodosQuickAdd } from './TodosQuickAdd';

const onCreate = vi.fn<(payload: ItemDraftInput) => void>();
// A Friday.
const TODAY = '2027-01-15';

function open(todayIso = TODAY, defaultReminderMin?: number | null) {
  render(
    <TodosQuickAdd
      todayIso={todayIso}
      activeWorkspaceId="w"
      defaultWorkspaceId="w"
      workspaces={[]}
      defaultReminderMin={defaultReminderMin}
      onCreateInline={onCreate}
    />
  );
  type('New todo title', 'Take medicine');
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = (select: string, option: string) => {
  fireEvent.click(screen.getByLabelText(select));
  // The menu is placed by layout, which this DOM does not have, so it stays "hidden".
  const options = screen.getAllByRole('option', { hidden: true });
  fireEvent.click(options.find(o => o.textContent === option)!);
};
const more = () => fireEvent.click(screen.getByText('More options'));
const add = () => {
  fireEvent.click(screen.getByText('Add'));
  return onCreate.mock.lastCall![0];
};

beforeEach(() => vi.useFakeTimers({ now: new Date(2027, 0, 15, 8) }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  onCreate.mockClear();
});

it('adds a plain todo as before', () => {
  open();
  expect(screen.queryByLabelText('Due time')).toBeNull();
  expect(add()).toMatchObject({
    title: 'Take medicine',
    type: 'note',
    dueDate: TODAY,
    dueTime: null,
    alertBeforeMin: null,
    repeat: null,
    tags: [],
    items: undefined,
  });
});

it('adds a todo with every option', () => {
  open();
  more();
  type('Due time', '09:00');
  choose('Repeat', 'Every day');
  choose('Alert before time', 'At time');
  choose('Ring again', 'Every 5m until done');
  type('New subtask', 'With water');
  fireEvent.keyDown(screen.getByLabelText('New subtask'), { key: 'Enter' });
  type('New subtask', 'After food');
  fireEvent.blur(screen.getByLabelText('New subtask'));
  type('Tags', '#Health, home');
  type('Notes', ' One pill ');

  const todo = add();
  expect(todo).toMatchObject({
    type: 'checklist',
    dueDate: TODAY,
    dueTime: '09:00',
    alertBeforeMin: 0,
    alertEveryMin: 5,
    repeat: 'daily',
    body: 'One pill',
    tags: ['health', 'home'],
  });
  expect(todo.items?.map(s => [s.text, s.done])).toEqual([
    ['With water', false],
    ['After food', false],
  ]);

  // The next todo starts empty.
  type('New todo title', 'Second');
  vi.advanceTimersByTime(1000);
  expect(add()).toMatchObject({ dueTime: null, repeat: null, body: '' });
});

it('adds a typed subtask that was not confirmed, also with the options closed', () => {
  open();
  more();
  type('New subtask', 'With water');
  more();
  expect(add()).toMatchObject({
    type: 'checklist',
    items: [{ text: 'With water' }],
  });
  type('New todo title', 'Second');
  vi.advanceTimersByTime(1000);
  expect(add().items).toBeUndefined();
});

it('a first time brings the default reminder; "No alert" then stays off', () => {
  open();
  more();
  expect(screen.queryByLabelText('Ring again')).toBeNull();
  type('Due time', '09:00');
  expect(screen.getByLabelText('Alert before time').textContent).toContain(
    '10m before'
  );
  type('Due time', '09:30');
  choose('Alert before time', 'No alert');
  type('Due time', '09:45');
  expect(add()).toMatchObject({ dueTime: '09:45', alertBeforeMin: null });
});

it('respects reminders switched off in Settings', () => {
  open(TODAY, null);
  more();
  type('Due time', '09:00');
  expect(add().alertBeforeMin).toBeNull();
});

it('"every weekday" chosen on a Saturday starts on Monday', () => {
  open('2027-01-16');
  more();
  choose('Repeat', 'Every weekday');
  expect(add()).toMatchObject({ dueDate: '2027-01-18', repeat: 'weekdays' });
});

it('refuses a past date', () => {
  open();
  fireEvent.focus(screen.getByLabelText('New todo title'));
  type('Todo due date', '2027-01-10');
  fireEvent.click(screen.getByText('Add'));
  expect(onCreate).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('Past dates');
});

it('keeps its options open until the click that leaves it is done', () => {
  open();
  const input = screen.getByLabelText('New todo title');
  act(() => input.focus());
  fireEvent.keyDown(input, { key: 'Enter' });
  const options = () => screen.queryByLabelText('Task Priority');
  const wait = () => act(() => vi.runAllTimers());

  fireEvent.pointerDown(document.body);
  act(() => input.blur());
  wait();
  // Closing now would move the list away under the pointer.
  expect(options()).not.toBeNull();
  fireEvent.pointerUp(document.body);
  expect(options()).not.toBeNull();
  wait();
  expect(options()).toBeNull();
});

it('TO3 preserves pasted titles and ignores empty or duplicate Enter presses', () => {
  open();
  const input = screen.getByLabelText('New todo title') as HTMLInputElement;
  for (const title of ['', '   ']) {
    type('New todo title', title);
    fireEvent.keyDown(input, { key: 'Enter' });
  }
  expect(onCreate).not.toHaveBeenCalled();
  const titles = [
    'x'.repeat(200),
    '🎯 < > & " / \\',
    'long title '.repeat(30).trim(),
  ];
  for (const title of titles) {
    expect(input.maxLength < 0 || input.maxLength >= title.length).toBe(true);
    type('New todo title', title);
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter' });
  }
  expect(onCreate.mock.calls.map(([item]) => item.title)).toEqual(titles);
});

it('keeps what was typed while another view is open', () => {
  const quickAddDraftRef = { current: null };
  const bar = (
    <TodosQuickAdd
      todayIso={TODAY}
      activeWorkspaceId="w"
      defaultWorkspaceId="w"
      workspaces={[]}
      onCreateInline={onCreate}
      quickAddDraftRef={quickAddDraftRef}
    />
  );
  const { unmount } = render(bar);
  type('New todo title', 'Take medicine');
  more();
  type('Due time', '09:45');
  unmount();
  render(bar);
  expect(add()).toMatchObject({ title: 'Take medicine', dueTime: '09:45' });
  cleanup();
  render(bar);
  expect(screen.getByLabelText('New todo title')).toHaveProperty('value', '');
});
