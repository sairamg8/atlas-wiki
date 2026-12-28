// @vitest-environment happy-dom
// Saving and copying a todo in the editor, with the real Todos screen model.
import { act, renderHook } from '@testing-library/react';
import {
  createInitialSnapshot,
  nextRepeatDate,
  type TesseraItem,
} from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SNAPSHOT_STORAGE_KEY } from '../services/storage';
import { useTodosModel } from './useTodosModel';
import { TodosProvider } from './useTodosSync';

const demo = createInitialSnapshot(1_700_000_000_000);
/** A Wednesday. */
const TODAY = '2027-01-13';
const at = (time: string) => new Date(`${TODAY}T${time}`).getTime();
const settle = () => act(() => vi.advanceTimersByTimeAsync(500));

async function open(over: Partial<TesseraItem>) {
  const item = {
    ...demo.items[0]!,
    status: 'todo', // the first demo todo is done
    dueDate: TODAY,
    repeat: null,
    ...over,
  };
  localStorage.setItem(
    SNAPSHOT_STORAGE_KEY,
    JSON.stringify({ ...demo, items: [item], sessions: [] })
  );
  const { result } = renderHook(
    () =>
      useTodosModel({ directory: [], dark: false, isActive: true } as never),
    { wrapper: TodosProvider }
  );
  await settle();
  return {
    model: () => result.current,
    item: result.current.snapshot.items[0]!,
  };
}

/** The copy as it is saved without a change. */
async function duplicate(over: Partial<TesseraItem>) {
  const { model, item } = await open(over);
  await act(() => model().duplicateDraftInZen(item));
  let saved!: TesseraItem | null;
  act(() => {
    saved = model().handleSaveZenDraft(model().zenTarget!.item, true);
  });
  return saved!;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: at('17:05') });
});
afterEach(() => void vi.useRealTimers());

it.each([
  ['the alert', { alertBeforeMin: 30 }],
  ['the time', { dueTime: '19:00' }],
])('a new choice of %s ends the wait for the old alert', async (_, change) => {
  const { model, item } = await open({
    repeat: 'daily',
    dueTime: '18:00',
    alertBeforeMin: 60,
    snoozedUntil: at('18:00'),
  });
  act(() => {
    model().handleSaveZenDraft({ ...item, ...change }, false, {
      baseItem: item,
    });
  });
  expect(model().snapshot.items[0]).toMatchObject(change);
  expect(model().snapshot.items[0]!.snoozedUntil).toBeNull();
});

it('a copy of a carried weekly todo keeps its day of the week', async () => {
  const copy = await duplicate({
    repeat: 'weekly',
    carriedFromDate: '2027-01-11',
  });
  expect(copy.dueDate).toBe(TODAY);
  expect(nextRepeatDate(copy, TODAY)).toBe('2027-01-18');
});

it('a copy of a monthly todo keeps the 31st', async () => {
  const copy = await duplicate({
    repeat: 'monthly',
    dueDate: '2027-02-28',
    repeatDay: 31,
  });
  expect(nextRepeatDate(copy, '2027-02-28')).toBe('2027-03-31');
});

it('a copy of a todo without an alert has none either', async () => {
  const copy = await duplicate({ dueTime: '20:00', alertBeforeMin: null });
  expect(copy.alertBeforeMin).toBeNull();
});
