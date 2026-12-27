// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import type { TesseraItem } from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  android: true,
  granted: false,
  ask: vi.fn(),
  sync: vi.fn(async (_reminders: unknown[]) => true),
}));
vi.mock('../services/storage', () => ({
  isAndroidNative: () => native.android,
  checkAndroidNotificationPermission: async () => native.granted,
  checkAndroidExactAlarmPermission: async () => true,
  askAndroidNotificationPermission: native.ask,
  requestAndroidNotificationPermission: async () => native.ask(),
}));
vi.mock('../services/native/taskReminderBridge', () => ({
  syncNativeTaskReminders: native.sync,
}));
vi.mock('../services/audio', () => ({ AudioEngine: {} }));

const todo = (over: Partial<TesseraItem> = {}) =>
  ({
    id: 'a',
    title: 'Synced todo',
    status: 'todo',
    dueDate: '2099-01-15',
    dueTime: '10:00',
    alertBeforeMin: 10,
    ...over,
  }) as TesseraItem;
const visibility = (value: string) =>
  Object.defineProperty(document, 'visibilityState', {
    value,
    configurable: true,
  });
const settle = () => new Promise(resolve => setTimeout(resolve));

/** A fresh app start: module state is new, localStorage is what was left. */
async function startApp() {
  vi.resetModules();
  const { useNativeTaskReminders } = await import('./useTaskDueAlerts');
  const { promptAndroidFocusPermissions } =
    await import('./androidFocusPermissions');
  return {
    async receive(...items: TesseraItem[]) {
      const calls = native.sync.mock.calls.length;
      renderHook(() => useNativeTaskReminders(items, true, 'chime'));
      await vi.waitFor(() =>
        expect(native.sync.mock.calls.length).toBeGreaterThan(calls)
      );
      await settle();
    },
    async saveReminderHere() {
      const toast = vi.fn();
      promptAndroidFocusPermissions(toast, true);
      await settle();
      return toast;
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  visibility('visible');
  native.android = true;
  native.granted = false;
});
afterEach(() => vi.clearAllMocks());

it('asks when a reminder arrives by sync, once per app start', async () => {
  const app = await startApp();
  await app.receive(todo());
  await app.receive(todo({ dueTime: '11:00' }));
  expect(native.ask).toHaveBeenCalledTimes(1);

  // Swiped away, or the flag came back with a restored backup: ask again.
  const next = await startApp();
  await next.receive(todo());
  expect(native.ask).toHaveBeenCalledTimes(2);
});

it('does not ask without a reminder, when allowed, or off Android', async () => {
  const app = await startApp();
  await app.receive(todo({ alertBeforeMin: null }));
  native.granted = true;
  await app.receive(todo());
  native.granted = false;
  native.android = false;
  await app.receive(todo());
  expect(native.ask).not.toHaveBeenCalled();
});

it('waits until the app is on screen', async () => {
  visibility('hidden');
  const app = await startApp();
  await app.receive(todo());
  expect(native.ask).not.toHaveBeenCalled();
  visibility('visible');
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(() => expect(native.ask).toHaveBeenCalledTimes(1));
});

it('shares the one dialog with a reminder saved on this phone', async () => {
  const app = await startApp();
  await app.saveReminderHere();
  await app.receive(todo());
  expect(native.ask).toHaveBeenCalledTimes(1);

  const next = await startApp();
  await next.receive(todo());
  const toast = await next.saveReminderHere();
  expect(native.ask).toHaveBeenCalledTimes(2);
  expect(toast).toHaveBeenCalledWith(
    expect.stringContaining('Notifications are off')
  );
});
