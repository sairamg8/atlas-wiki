import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ dir: '', shown: vi.fn() }));
vi.mock('electron', () => ({ app: { getPath: () => h.dir } }));
vi.mock('../../src/main/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn() },
}));
vi.mock('../../src/main/tessera-focus/notify', () => ({
  showTesseraNotification: h.shown,
}));

const MIN = 60_000;
const HOUR = 60 * MIN;
const shown = h.shown;

/** A fresh copy of the main process module, as after an app start. */
async function startApp() {
  const now = Date.now();
  vi.clearAllTimers(); // resets the clock too
  vi.setSystemTime(now);
  vi.resetModules();
  return import('../../src/main/tessera-focus');
}
type App = Awaited<ReturnType<typeof startApp>>;
const sync = (app: App, list: unknown[]) =>
  app.tesseraFocusHandlers.syncTaskReminders(undefined as never, list);

const inMin = (min: number, id = 'a') => ({
  id,
  title: id,
  body: 'Due now',
  atMs: Date.now() + min * MIN,
});
/** Suspend: the wall clock moves on, Node's timers do not. */
const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(() => {
  h.dir = fs.mkdtempSync(join(tmpdir(), 'atlas-reminders-'));
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 23, 9, 0));
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  fs.rmSync(h.dir, { recursive: true, force: true });
});

it('shows a reminder that came due during sleep within a minute, once', async () => {
  const app = await startApp();
  const list = [inMin(60)];
  await sync(app, list);
  sleep(2 * HOUR);
  vi.advanceTimersByTime(MIN);
  expect(shown).toHaveBeenCalledExactlyOnceWith('a', 'Due now');
  expect(app.isTesseraFocusKeepAlive()).toBe(false);

  await sync(app, list);
  vi.advanceTimersByTime(HOUR);
  expect(shown).toHaveBeenCalledTimes(1);
});

it('is on time when the laptop wakes shortly before the reminder', async () => {
  const app = await startApp();
  await sync(app, [inMin(60)]);
  sleep(58 * MIN);
  vi.advanceTimersByTime(MIN);
  expect(shown).not.toHaveBeenCalled();
  vi.advanceTimersByTime(MIN);
  expect(shown).toHaveBeenCalledTimes(1);
});

it('shows a missed reminder when the first thing after wake is a todo change', async () => {
  const app = await startApp();
  const list = [inMin(60)];
  await sync(app, list);
  sleep(2 * HOUR);
  await sync(app, [...list, inMin(60, 'b')]);
  expect(shown).toHaveBeenCalledExactlyOnceWith('a', 'Due now');
});

it('stays silent for a missed reminder whose todo was closed or moved', async () => {
  const app = await startApp();
  await sync(app, [inMin(60, 'closed'), inMin(60, 'x|10:00')]);
  sleep(2 * HOUR);
  await sync(app, [inMin(60, 'x|12:00')]);
  vi.advanceTimersByTime(59 * MIN);
  expect(shown).not.toHaveBeenCalled();
  vi.advanceTimersByTime(MIN);
  expect(shown).toHaveBeenCalledExactlyOnceWith('x|12:00', 'Due now');
});

it('shows a reminder that came due while the app was closed, once', async () => {
  const list = [inMin(5)];
  await sync(await startApp(), list);
  sleep(10 * MIN);
  let app = await startApp();
  app.restoreTaskReminders();
  expect(shown).toHaveBeenCalledTimes(1);
  await sync(app, list);

  app = await startApp();
  app.restoreTaskReminders();
  await sync(app, list);
  vi.advanceTimersByTime(HOUR);
  expect(shown).toHaveBeenCalledTimes(1);
});

it('says when a missed todo was due instead of "Due now"', async () => {
  const soon = new Date('2026-12-26T09:10:00');
  vi.setSystemTime(new Date('2026-12-26T09:00:00'));
  const reminder = {
    id: 'a|2026-12-26|09:15|5',
    title: 'Dentist',
    body: 'Due in 5 min (09:15)',
    atMs: soon.getTime(),
  };
  await sync(await startApp(), [reminder]);
  sleep(3 * HOUR);
  (await startApp()).restoreTaskReminders();
  expect(shown).toHaveBeenLastCalledWith('Dentist', 'Due at 09:15');

  // Missed in the evening, the laptop is opened the next morning.
  const due = new Date('2026-12-26T22:00');
  const late = {
    ...reminder,
    id: 'b|2026-12-26|22:00|0',
    atMs: due.getTime(),
  };
  await sync(await startApp(), [late]);
  vi.setSystemTime(new Date('2026-12-27T08:00:00'));
  (await startApp()).restoreTaskReminders();
  const day = due.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
  expect(shown).toHaveBeenLastCalledWith('Dentist', `Due ${day} at 22:00`);
});

it('uses the saved list when the todos arrive before the restore', async () => {
  const list = [inMin(5)];
  await sync(await startApp(), list);
  sleep(10 * MIN);
  const app = await startApp();
  await sync(app, list);
  app.restoreTaskReminders();
  expect(shown).toHaveBeenCalledTimes(1);
});

it('does not repeat a reminder when its todo is completed and reopened', async () => {
  const app = await startApp();
  const list = [inMin(1)];
  await sync(app, list);
  vi.advanceTimersByTime(MIN);
  await sync(app, []);
  await sync(app, list);
  vi.advanceTimersByTime(HOUR);
  expect(shown).toHaveBeenCalledTimes(1);
});

it('shows nothing that is more than a day late', async () => {
  const app = await startApp();
  await sync(app, [inMin(60)]);
  sleep(26 * HOUR);
  vi.advanceTimersByTime(HOUR);
  expect(shown).not.toHaveBeenCalled();
  expect(app.isTesseraFocusKeepAlive()).toBe(false);
});

it('shows a new reminder that came due on its way here, but not an old one', async () => {
  const app = await startApp();
  await sync(app, [inMin(-0.01, 'just now'), inMin(-30, 'old')]);
  vi.advanceTimersByTime(HOUR);
  expect(shown).toHaveBeenCalledExactlyOnceWith('just now', 'Due now');
});

it('keeps the local time of a reminder when the time zone changes', async () => {
  const zone = process.env.TZ;
  const moveTo = (tz: string) => {
    process.env.TZ = tz;
  };
  try {
    moveTo('Asia/Kolkata');
    vi.setSystemTime(new Date('2026-12-23T09:00'));
    const app = await startApp();
    const at = (time: string) => new Date(`2026-12-23T${time}`).getTime();
    await sync(app, [
      {
        id: 'a|2026-12-23|15:00|10',
        title: 'a',
        body: 'Due in 10 min (15:00)',
        atMs: at('14:50'),
      },
    ]);
    moveTo('Europe/London');
    vi.advanceTimersByTime(at('14:50') - Date.now() - 1);
    expect(shown).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(shown).toHaveBeenCalledTimes(1);
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

it('rings the focus and break alarms within a minute after sleep', async () => {
  const { tesseraFocusHandlers: handlers } = await startApp();
  const alarm = { running: true, delayMs: 25 * MIN };
  await handlers.syncFocusAlarm(undefined as never, alarm);
  await handlers.syncBreakAlarm(undefined as never, alarm);
  sleep(HOUR);
  vi.advanceTimersByTime(MIN);
  expect(shown.mock.calls.map(([title]) => title)).toEqual([
    'Focus complete',
    'Break over',
  ]);
});
