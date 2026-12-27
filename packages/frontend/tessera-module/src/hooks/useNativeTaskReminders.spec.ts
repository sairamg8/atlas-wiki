// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import type { TesseraItem, TonePreset } from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const sync = vi.hoisted(() =>
  vi.fn(async (_reminders: { atMs: number; tone?: string }[]) => true)
);
vi.mock('../services/native/taskReminderBridge', () => ({
  syncNativeTaskReminders: sync,
}));
vi.mock('./androidFocusPermissions', () => ({
  askForReminderNotifications: async () => {},
}));

import { useNativeTaskReminders } from './useTaskDueAlerts';

beforeEach(() => sync.mockClear());
afterEach(() => vi.unstubAllEnvs());

const items = [
  {
    id: 'a',
    title: 'Call',
    status: 'todo',
    dueDate: '2099-01-15',
    dueTime: '09:00',
    alertBeforeMin: 0,
  },
] as TesseraItem[];

it('tells the phone when another tone is picked', async () => {
  const { rerender, unmount } = renderHook(
    (tone: TonePreset) => useNativeTaskReminders(items, true, tone),
    { initialProps: 'chime' }
  );
  await act(async () => rerender('bowl'));
  expect(sync.mock.calls.map(([list]) => list[0]!.tone)).toEqual([
    'chime',
    'bowl',
  ]);
  unmount();
});

it('moves reminders to the new time zone when the app comes back', async () => {
  vi.stubEnv('TZ', 'Asia/Kolkata');
  const { unmount } = renderHook(() =>
    useNativeTaskReminders(items, true, 'chime')
  );
  const comeBack = () =>
    act(async () => window.dispatchEvent(new Event('focus')));
  await comeBack();
  expect(sync).toHaveBeenCalledTimes(1);

  vi.stubEnv('TZ', 'Europe/London');
  await comeBack();
  expect(sync).toHaveBeenCalledTimes(2);
  const { atMs } = sync.mock.lastCall![0][0]!;
  expect(new Date(atMs).toISOString()).toBe('2099-01-15T09:00:00.000Z');
  unmount();
});
