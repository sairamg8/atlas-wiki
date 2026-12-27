import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ dir: '', close: vi.fn(), shown: vi.fn() }));
vi.mock('electron', () => ({ app: { getPath: () => h.dir } }));
vi.mock('../../src/main/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn() },
}));
vi.mock('../../src/main/tessera-focus/notify', () => ({
  showTesseraNotification: h.shown,
}));

const MIN = 60_000;
const HOUR = 60 * MIN;
const START = new Date(2026, 11, 23, 9, 0).getTime();

async function startApp() {
  const now = Date.now();
  vi.clearAllTimers();
  vi.setSystemTime(now);
  vi.resetModules();
  return import('../../src/main/tessera-focus');
}
type App = Awaited<ReturnType<typeof startApp>>;
const sync = (app: App, list: unknown[]) =>
  app.tesseraFocusHandlers.syncTaskReminders(undefined as never, list);
const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);

/** Rings from 09:10 every 5 minutes until 10:10. */
const ringing = (over = {}) => ({
  id: 'a',
  title: 'Medicine',
  body: 'Due at 09:10',
  atMs: START + 10 * MIN,
  everyMin: 5,
  untilMs: START + 70 * MIN,
  ...over,
});
let rings: number[];
/** Minutes after 09:00 at which it rang. */
const rang = () => rings.map(ms => (ms - START) / MIN);

beforeEach(() => {
  h.dir = fs.mkdtempSync(join(tmpdir(), 'atlas-reminders-'));
  vi.useFakeTimers();
  vi.setSystemTime(START);
  rings = [];
  h.shown.mockImplementation(() => {
    rings.push(Date.now());
    return { close: h.close };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  fs.rmSync(h.dir, { recursive: true, force: true });
});

it('rings every 5 minutes until its end', async () => {
  const app = await startApp();
  await sync(app, [ringing()]);
  vi.advanceTimersByTime(26 * MIN);
  expect(rang()).toEqual([10, 15, 20, 25]);
  expect(app.isTesseraFocusKeepAlive()).toBe(true);
  vi.advanceTimersByTime(3 * HOUR);
  expect(rang().at(-1)).toBe(65);
  expect(rings).toHaveLength(12);
  expect(app.isTesseraFocusKeepAlive()).toBe(false);
});

it('shows one notification at a time', async () => {
  const app = await startApp();
  await sync(app, [ringing()]);
  vi.advanceTimersByTime(21 * MIN);
  expect(rings).toHaveLength(3);
  expect(h.close).toHaveBeenCalledTimes(2);
});

it('stops and takes its notification away when the todo is done', async () => {
  const app = await startApp();
  await sync(app, [ringing()]);
  vi.advanceTimersByTime(16 * MIN);
  h.close.mockClear();
  await sync(app, []);
  expect(h.close).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(HOUR);
  expect(rang()).toEqual([10, 15]);
});

it('keeps its rhythm when other todos change', async () => {
  const app = await startApp();
  await sync(app, [ringing()]);
  for (let i = 0; i < 24; i++) {
    vi.advanceTimersByTime(MIN);
    await sync(app, [
      ringing(),
      { ...ringing(), id: `x${i}`, atMs: START + 9 * HOUR },
    ]);
  }
  expect(rang()).toEqual([10, 15, 20]);
});

it('rings once after sleep, then goes on in the same rhythm', async () => {
  const app = await startApp();
  await sync(app, [ringing()]);
  sleep(32 * MIN);
  vi.advanceTimersByTime(MIN);
  expect(rings).toHaveLength(1);
  vi.advanceTimersByTime(8 * MIN);
  expect(rang().slice(1)).toEqual([35, 40]);
});

it('goes on ringing after the app was restarted', async () => {
  await sync(await startApp(), [ringing()]);
  vi.advanceTimersByTime(11 * MIN);
  expect(rang()).toEqual([10]);
  sleep(6 * MIN);
  const app = await startApp();
  app.restoreTaskReminders();
  vi.advanceTimersByTime(4 * MIN);
  expect(rang()).toEqual([10, 17, 20]);
});

it('joins the rhythm of a todo that already rings on another device', async () => {
  const app = await startApp();
  sleep(22 * MIN);
  await sync(app, [ringing()]);
  vi.advanceTimersByTime(9 * MIN);
  expect(rang()).toEqual([25, 30]);
});

it('a snoozed todo waits, then rings again', async () => {
  const app = await startApp();
  await sync(app, [ringing()]);
  vi.advanceTimersByTime(11 * MIN);
  await sync(app, [ringing({ id: 'a|snoozed', atMs: START + 21 * MIN })]);
  vi.advanceTimersByTime(16 * MIN);
  expect(rang()).toEqual([10, 21, 26]);
});

it('a daily todo rings each day without the renderer', async () => {
  const day = 24 * HOUR;
  const app = await startApp();
  await sync(
    app,
    [0, 1, 2].map(n => ({
      id: `a|${n}`,
      title: 'Medicine',
      body: 'Due now',
      atMs: START + 10 * MIN + n * day,
    }))
  );
  vi.advanceTimersByTime(2 * day + HOUR);
  expect(rang()).toEqual([10, 10 + 1440, 10 + 2880]);
});

it('reads the list an older version saved', async () => {
  const saved = [
    { id: 'shown', title: 's', body: '', atMs: START - MIN, settled: true },
    { id: 'open', title: 'o', body: '', atMs: START + MIN, settled: false },
  ];
  fs.writeFileSync(
    join(h.dir, 'tessera-reminders.json'),
    JSON.stringify(saved)
  );
  (await startApp()).restoreTaskReminders();
  vi.advanceTimersByTime(HOUR);
  expect(rang()).toEqual([1]);
});
