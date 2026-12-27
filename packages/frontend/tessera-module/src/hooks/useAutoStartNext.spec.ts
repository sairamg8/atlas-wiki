// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import type {
  AppPreferences,
  TesseraItem,
  TesseraSnapshot,
} from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { upNext, useAutoStartNext } from './useAutoStartNext';

const TODAY = '2027-01-15';
const item = (id: string, over: Partial<TesseraItem> = {}) =>
  ({
    id,
    title: id,
    status: 'todo',
    priority: 'medium',
    dueDate: TODAY,
    updatedAt: 1,
    ...over,
  }) as TesseraItem;
const next = (...items: TesseraItem[]) =>
  upNext([item('current'), ...items], 'current', TODAY).map(it => it.id);

beforeEach(() => void vi.useFakeTimers({ now: new Date(`${TODAY}T10:00`) }));
afterEach(() => void vi.useRealTimers());

it('L6 never picks one that waits for something', () => {
  const blocked = item('blocked', { status: 'blocked', priority: 'critical' });
  const held = item('held', { status: 'on_hold', dueDate: null });
  expect(next(blocked, held)).toEqual([]);
  expect(next(blocked, held, item('open'))).toEqual(['open']);
  expect(next(blocked, item('late', { dueDate: '2027-01-10' }))).toEqual([
    'late',
  ]);
  expect(next(item('doing', { status: 'inprogress' }))).toEqual(['doing']);
});

it('L6 when today has none left: overdue and undated ones, no later ones', () => {
  // A daily todo that was completed today.
  const daily = item('daily', { repeat: 'daily', dueDate: '2027-01-16' });
  expect(next(daily)).toEqual([]);
  expect(
    next(
      daily,
      item('undated', { dueDate: null, updatedAt: 2 }),
      item('late', { dueDate: '2027-01-14' })
    )
  ).toEqual(['undated', 'late']);
});

it.each([
  ['completed, so it is due tomorrow', { dueDate: '2027-01-16' }, 0],
  ['blocked', { status: 'blocked' as const }, 0],
  ['unchanged', {}, 1],
])('L6 before it starts it can still change: %s', (_, change, starts) => {
  const start = vi.fn();
  const snapshotRef = {
    current: { items: [item('daily')] } as TesseraSnapshot,
  };
  const { result } = renderHook(() =>
    useAutoStartNext({
      prefs: { autoStartNextTask: true } as AppPreferences,
      snapshotRef,
      busy: false,
      showToast: vi.fn(),
      start,
    })
  );
  act(() => result.current(item('daily')));
  snapshotRef.current = {
    items: [item('daily', change)],
  } as TesseraSnapshot;
  act(() => void vi.advanceTimersByTime(10_000));
  expect(start).toHaveBeenCalledTimes(starts);
});

it.each([
  ['left alone', 1, 1],
  ['undone', Date.parse(`${TODAY}T10:00:02`), 0],
])(
  'shows the next task after Undo, until it starts: %s',
  (_, updatedAt, times) => {
    const [start, showToast] = [vi.fn(), vi.fn()];
    const snapshotRef = {
      current: { items: [item('daily'), item('done')] } as TesseraSnapshot,
    };
    const { result } = renderHook(() =>
      useAutoStartNext({
        prefs: { autoStartNextTask: true } as AppPreferences,
        snapshotRef,
        busy: false,
        showToast,
        start,
      })
    );
    act(() => result.current(item('daily'), 'done'));
    snapshotRef.current = {
      items: [item('daily'), item('done', { updatedAt })],
    } as TesseraSnapshot;
    act(() => void vi.advanceTimersByTime(3900));
    expect(showToast).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(6100));
    expect(start).toHaveBeenCalledTimes(times);
    expect(
      showToast.mock.calls.map(([text, more]) => [text, more.durationMs])
    ).toEqual(times ? [['Next: "daily" starting in 6s', 6000]] : []);
  }
);
