import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  isTesseraFocusKeepAlive,
  tesseraFocusHandlers as handlers,
} from '../../src/main/tessera-focus';
import { showTesseraNotification } from '../../src/main/tessera-focus/notify';

vi.mock('electron', () => ({ app: { getPath: () => '/test' } }));
vi.mock('node:fs', () => ({ default: { writeFileSync: vi.fn() } }));
vi.mock('../../src/main/logger', () => ({ logger: { error: vi.fn() } }));
vi.mock('../../src/main/tessera-focus/notify', () => ({
  showTesseraNotification: vi.fn(),
}));

const event = undefined as never;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  await handlers.syncFocusAlarm(event);
  await handlers.syncTaskReminders(event, []);
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('dismisses the previous alert without cancelling a newly started focus', async () => {
  const start = { running: true, delayMs: 5000, taskTitle: 'A' };
  await handlers.syncFocusAlarm(event, start);
  await handlers.dismissFocusAlarm();
  expect(isTesseraFocusKeepAlive()).toBe(true);
  vi.advanceTimersByTime(1000);
  await handlers.syncFocusAlarm(event, { running: false });
  vi.advanceTimersByTime(5000);
  expect(showTesseraNotification).not.toHaveBeenCalled();
  await handlers.syncFocusAlarm(event, start);
  await handlers.dismissFocusAlarm();
  vi.advanceTimersByTime(5000);
  expect(showTesseraNotification).toHaveBeenCalledExactlyOnceWith(
    'Focus complete',
    'A: time is up.'
  );
  expect(isTesseraFocusKeepAlive()).toBe(false);
});

it('replaces reminders and delivers long waits once after window close', async () => {
  // Without it the time zone is read again every minute: 2 ms each, for 31 days.
  vi.stubEnv('TZ', 'UTC');
  const delay = 31 * 86400000;
  const reminder = {
    id: 'a',
    title: 'Due',
    body: 'Now',
    atMs: Date.now() + 50,
  };
  await handlers.syncTaskReminders(event, [reminder]);
  await handlers.syncTaskReminders(event, [
    { ...reminder, atMs: Date.now() + delay },
  ]);
  vi.advanceTimersByTime(delay - 1);
  expect(showTesseraNotification).not.toHaveBeenCalled();
  expect(isTesseraFocusKeepAlive()).toBe(true);
  vi.advanceTimersByTime(1);
  expect(showTesseraNotification).toHaveBeenCalledExactlyOnceWith('Due', 'Now');
  expect(isTesseraFocusKeepAlive()).toBe(false);
  vi.unstubAllEnvs();
});
