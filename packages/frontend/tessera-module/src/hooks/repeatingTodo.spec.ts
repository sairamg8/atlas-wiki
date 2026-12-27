// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { TesseraItem, TesseraSnapshot } from '@tessera/core';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { snoozeTodo } from '../services/taskReminders';
import { type ShowToastOptions, useAppState } from './useAppState';
import { useItemUpdate } from './useItemUpdate';
import { useReminderActions } from './useReminderActions';
import { useTaskDueAlerts } from './useTaskDueAlerts';

const tone = vi.hoisted(() => vi.fn());
vi.mock('../services/audio', () => ({
  AudioEngine: { playCompletionTone: tone, playPop: vi.fn() },
}));

const MIN = 60_000;
const TODAY = '2027-01-15';
const todo = (over: Partial<TesseraItem> = {}) =>
  ({
    id: 'a',
    key: 'TES-1',
    title: 'Take medicine',
    status: 'todo',
    dueDate: TODAY,
    dueTime: '09:00',
    alertBeforeMin: 0,
    loggedMin: 0,
    updatedAt: 1,
    ...over,
  }) as TesseraItem;

const toast = vi.fn<(message: string, opts?: ShowToastOptions) => void>();
let phoneQueue: unknown[];

/** The hooks around one snapshot, as TodosProvider and the Todos screen use them. */
function start(...items: TesseraItem[]) {
  const { result } = renderHook(() => {
    const [snapshot, setSnapshot] = useState({
      items,
      sessions: [],
    } as unknown as TesseraSnapshot);
    const snapshotRef = useRef(snapshot);
    snapshotRef.current = snapshot;
    const updateItem = useItemUpdate({
      prefs: {} as never,
      snapshotRef,
      activeFocusRef: useRef(null),
      setActiveFocus: vi.fn(),
      setSnapshot,
      showToast: toast,
    });
    useReminderActions({ storageHydrated: true, snapshotRef, updateItem });
    useTaskDueAlerts({
      items: snapshot.items,
      storageHydrated: true,
      nativeRemindersRef: useRef(false),
      soundEnabled: true,
      onShowToast: toast,
      onSelectItem: vi.fn(),
      onSnooze: id => setSnapshot(s => snoozeTodo(s, id, Date.now())),
    });
    return { items: snapshot.items, updateItem };
  });
  return result;
}
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const press = (...actions: object[]) => {
  phoneQueue.push(...actions);
  act(() =>
    (
      window as unknown as { __tesseraCheckReminderActions: () => void }
    ).__tesseraCheckReminderActions()
  );
};
const reminders = () =>
  toast.mock.calls.filter(([m]) => m.startsWith('Reminder:'));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date(2027, 0, 15, 8, 59) });
  phoneQueue = [];
  (window as unknown as Record<string, unknown>).TesseraAndroid = {
    consumeReminderActionsJson: () => JSON.stringify(phoneQueue.splice(0)),
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('completing a daily todo moves it to tomorrow, and Undo brings it back', () => {
  const steps = [{ id: 's', text: 'With water', done: true }];
  const app = start(todo({ repeat: 'daily', items: steps }));
  act(() => app.current.updateItem('a', { status: 'done' }));
  expect(app.current.items[0]).toMatchObject({
    status: 'todo',
    dueDate: '2027-01-16',
    items: [{ done: false }],
  });
  const [message, opts] = toast.mock.lastCall!;
  expect(message).toBe('Completed TES-1 · next Tomorrow');
  act(() => opts!.onAction!());
  expect(app.current.items[0]).toMatchObject({
    status: 'todo',
    dueDate: TODAY,
    items: steps,
  });
});

it('completing a todo that does not repeat closes it', () => {
  const app = start(todo());
  act(() => app.current.updateItem('a', { status: 'done' }));
  expect(app.current.items[0]).toMatchObject({
    status: 'done',
    dueDate: TODAY,
  });
});

it('alerts again every 5 minutes until the todo is done', () => {
  const app = start(todo({ alertEveryMin: 5 }));
  expect(reminders()).toHaveLength(0);
  pass(MIN);
  expect(reminders()).toHaveLength(1);
  pass(4 * MIN);
  expect(reminders()).toHaveLength(1);
  pass(6 * MIN);
  expect(reminders()).toHaveLength(3);
  expect(tone).toHaveBeenCalledTimes(3);
  act(() => app.current.updateItem('a', { status: 'done' }));
  pass(30 * MIN);
  expect(reminders()).toHaveLength(3);
});

it('a single alert shows once', () => {
  start(todo());
  pass(30 * MIN);
  expect(reminders()).toHaveLength(1);
});

it('Snooze on the alert keeps it quiet for 10 minutes', () => {
  start(todo({ alertEveryMin: 5 }));
  pass(MIN);
  act(() => reminders()[0]![1]!.onAction!());
  pass(9 * MIN);
  expect(reminders()).toHaveLength(1);
  pass(MIN + 15_000);
  expect(reminders()).toHaveLength(2);
});

it('Done on the phone notification completes the todo', () => {
  const app = start(todo(), todo({ id: 'b', repeat: 'daily' }));
  press(
    { id: `a|${TODAY}|09:00|0`, action: 'done' },
    { id: `b|${TODAY}|09:00|0`, action: 'done' }
  );
  expect(app.current.items.map(i => [i.status, i.dueDate])).toEqual([
    ['done', TODAY],
    ['todo', '2027-01-16'],
  ]);
});

it('a press made while the app was closed is applied at the next start', () => {
  phoneQueue.push({ id: `a|${TODAY}|09:00|0`, action: 'done' });
  expect(start(todo()).current.items[0]!.status).toBe('done');
});

it('Snooze on the phone notification delays the alert everywhere', () => {
  const untilMs = Date.now() + 10 * MIN;
  const app = start(todo({ alertEveryMin: 5 }));
  press({ id: `a|${TODAY}|09:00|0|every5`, action: 'snooze', untilMs });
  expect(app.current.items[0]!.snoozedUntil).toBe(untilMs);
});

it('ignores a press for a date another device already completed', () => {
  const app = start(
    todo({ repeat: 'daily', dueDate: '2027-01-16' }),
    todo({ id: 'gone', deletedAt: 5 })
  );
  const before = app.current.items;
  press(
    { id: `a|${TODAY}|09:00|0`, action: 'done' },
    { id: `gone|${TODAY}|09:00|0`, action: 'done' },
    { id: 'unknown|x', action: 'done' }
  );
  expect(app.current.items).toEqual(before);
});

it('TO37 sounds, displays and notifies once for a timed todo', () => {
  const notify = vi.fn();
  vi.stubGlobal(
    'Notification',
    class {
      static permission = 'granted';
      constructor(title: string, options: NotificationOptions) {
        notify(title, options.body);
      }
    }
  );
  start(todo());
  pass(MIN - 1);
  expect(tone).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
  pass(1);
  expect(reminders()[0]?.[0]).toContain('Take medicine');
  expect(notify).toHaveBeenCalledWith(
    'Atlas Wiki: TES-1',
    expect.stringContaining('Take medicine')
  );
  pass(15 * MIN);
  expect(notify).toHaveBeenCalledOnce();
  expect(tone).toHaveBeenCalledOnce();
  expect(reminders()).toHaveLength(1);
});

it.each([5, 10, 15, 30, 60])('TO38 rings exactly %i minutes early', lead => {
  vi.setSystemTime(new Date(2027, 0, 15, 9, -lead - 1));
  start(todo({ alertBeforeMin: lead }));
  pass(MIN - 1);
  expect(reminders()).toHaveLength(0);
  pass(1);
  expect(reminders()).toHaveLength(1);
  pass(lead * MIN);
  expect(reminders()).toHaveLength(1);
});

it('TO41 shows both reminders due together with their own snooze actions', () => {
  const items = [todo(), todo({ id: 'b', key: 'TES-2', title: 'Call home' })];
  const snooze = vi.fn();
  const { result } = renderHook(() => {
    const app = useAppState();
    useTaskDueAlerts({
      items,
      storageHydrated: true,
      nativeRemindersRef: useRef(false),
      soundEnabled: false,
      onShowToast: app.showToast,
      onSelectItem: vi.fn(),
      onSnooze: snooze,
    });
    return app;
  });
  pass(MIN);
  const first = result.current.toast!;
  expect(first.message).toContain('Take medicine');
  act(() => {
    first.onAction!();
    result.current.dismissToast();
  });
  expect(result.current.toast?.message).toContain('Call home');
  act(() => result.current.toast?.onAction?.());
  expect(snooze.mock.calls).toEqual([['a'], ['b']]);
});

it('TO42 reports denied notifications in the in-app reminder', () => {
  vi.stubGlobal('Notification', { permission: 'denied' });
  start(todo());
  pass(MIN);
  expect(reminders()[0]?.[0]).toContain('Take medicine');
  expect(reminders()[0]?.[0]).toContain('Notifications are off');
  expect(tone).toHaveBeenCalledOnce();
});
