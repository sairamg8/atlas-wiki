// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { completeRepeating, type TesseraItem } from '@tessera/core';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { TodoRepeatRow } from './TodoRepeatRow';
import { ZenDueDateRow } from './ZenDueDateRow';

// Wednesday 20 January 2027; the todo was due on Monday the 18th.
const TODAY = '2027-01-20';
let draft: TesseraItem;
function Rows({ over }: { over: Partial<TesseraItem> }) {
  const [item, setItem] = useState({
    id: 'a',
    status: 'todo',
    dueDate: TODAY,
    carriedFromDate: '2027-01-18',
    ...over,
  } as TesseraItem);
  draft = item;
  const patch = (p: Partial<TesseraItem>) => setItem(it => ({ ...it, ...p }));
  return (
    <>
      <ZenDueDateRow draft={item} isNewDraft={false} patchDraft={patch} />
      <TodoRepeatRow draft={item} patchDraft={patch} />
    </>
  );
}
/** The options of the open Repeat menu. */
const options = () => {
  if (!screen.queryAllByRole('option', { hidden: true }).length)
    fireEvent.click(screen.getByLabelText('Repeat'));
  return screen.getAllByRole('option', { hidden: true });
};
const labels = () => options().map(o => o.textContent);
const choose = (match: RegExp) =>
  void fireEvent.click(options().find(o => match.test(o.textContent!))!);
const next = () => completeRepeating(draft, TODAY)!.dueDate;
const weekday = (day: number) =>
  new Date(2027, 0, day).toLocaleDateString(undefined, { weekday: 'long' });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 0, 20, 10), toFake: ['Date'] });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('a rule chosen on a carried todo counts from the day on screen', () => {
  render(<Rows over={{}} />);
  expect(labels()).toContain(`Every ${weekday(20)}`);
  choose(new RegExp(weekday(20)));
  expect(next()).toBe('2027-01-27');
  choose(/^Monthly/);
  expect(next()).toBe('2027-02-20');
});

it('a carried todo that repeats already shows and keeps its own day', () => {
  render(<Rows over={{ repeat: 'weekly' }} />);
  expect(labels()).toContain(`Every ${weekday(18)}`);
  choose(/^Monthly on day 18/);
  expect(next()).toBe('2027-02-18');
});

it('Today makes today the day of a carried todo', () => {
  render(<Rows over={{ repeat: 'weekly' }} />);
  fireEvent.click(screen.getByText('Today'));
  expect(labels()).toContain(`Every ${weekday(20)}`);
  expect(next()).toBe('2027-01-27');
});

it('a daily rule leaves the carried day alone', () => {
  render(<Rows over={{}} />);
  choose(/^Every day/);
  expect(draft).toMatchObject({
    repeat: 'daily',
    carriedFromDate: '2027-01-18',
  });
  choose(new RegExp(weekday(20)));
  expect(next()).toBe('2027-01-27');
});

it('a half-typed date clears nothing, ✕ also takes the time and the alert', () => {
  render(
    <Rows over={{ repeat: 'weekly', dueTime: '09:00', alertBeforeMin: 10 }} />
  );
  const input = screen.getByLabelText<HTMLInputElement>('Due date');
  Object.defineProperty(input, 'validity', { value: { badInput: true } });
  fireEvent.change(input, { target: { value: '' } });
  expect(draft).toMatchObject({ dueDate: TODAY, repeat: 'weekly' });
  fireEvent.click(screen.getByLabelText('Clear due date'));
  expect(draft).toMatchObject({
    dueDate: null,
    repeat: null,
    dueTime: null,
    alertBeforeMin: null,
  });
});
