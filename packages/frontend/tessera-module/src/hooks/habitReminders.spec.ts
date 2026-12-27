// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { TesseraItem } from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({
  syncTaskReminders: vi.fn((json: string) => JSON.parse(json).length),
  consumeReminderActionsJson: vi.fn(() => '[]'),
}));
vi.mock('../services/native/tauriAndroidAdapter', async original => ({
  ...(await original<object>()),
  getTauriAndroidRaw: () => phone,
}));
vi.mock('./androidFocusPermissions', () => ({
  askForReminderNotifications: async () => {},
}));

import {
  refreshHabitReminders,
  setHabitReminders,
  takeHabitPresses,
} from '../services/habitReminders';
import { consumeReminderActions } from '../services/native/taskReminderBridge';
import { useNativeTaskReminders } from './useTaskDueAlerts';

const habit = {
  id: 'habit/ws/h/09:00|2099-01-15|09:00|0',
  atMs: new Date('2099-01-15T09:00').getTime(),
  title: 'Walk',
  body: 'Due now',
  since: '2099-01-15',
};
const todos = [
  {
    id: 'a',
    title: 'Call',
    status: 'todo',
    dueDate: '2099-01-15',
    dueTime: '10:00',
    alertBeforeMin: 0,
  },
] as TesseraItem[];
const sent = () =>
  phone.syncTaskReminders.mock.calls.map(([json]) =>
    (JSON.parse(json) as { title: string; tone: string }[]).map(
      r => `${r.title} ${r.tone}`
    )
  );

beforeEach(() => {
  localStorage.clear();
  phone.syncTaskReminders.mockClear();
});
afterEach(() => {
  cleanup();
  setHabitReminders(() => []);
});

it('R1 todos and habits always go to the phone as one list', async () => {
  setHabitReminders(() => [habit]);
  const { rerender } = renderHook(
    ({ items, ready }) => useNativeTaskReminders(items, ready, 'chime'),
    { initialProps: { items: todos, ready: false } }
  );
  // The todos are not loaded: a list of habits alone would remove their alarms.
  act(() => refreshHabitReminders());
  expect(sent()).toEqual([]);
  await act(async () => rerender({ items: todos, ready: true }));
  // A todo is done, then a habit is ticked, then something else changes.
  await act(async () => rerender({ items: [], ready: true }));
  await act(async () => setHabitReminders(() => []));
  await act(async () => refreshHabitReminders());
  expect(sent()).toEqual([['Call chime', 'Walk chime'], ['Walk chime'], []]);
});

it('R7 presses on habits go to the habits, the others to the todos', () => {
  const todo = { id: 'a|2099-01-15|10:00|0', action: 'done' };
  const other = {
    id: 'habit/other/h/09:00|2099-01-15|09:00|0',
    action: 'done',
  };
  const own = { id: habit.id, action: 'snooze', untilMs: 5 };
  phone.consumeReminderActionsJson.mockReturnValueOnce(
    JSON.stringify([own, todo, other])
  );
  expect(consumeReminderActions()).toEqual([todo]);
  expect(takeHabitPresses('habit/ws/')).toEqual([own]);
  expect(takeHabitPresses('habit/ws/')).toEqual([]);
  expect(takeHabitPresses('habit/other/')).toEqual([other]);
});
