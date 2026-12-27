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

/**
 * Reminders that come again on days of the week, with the window closed all the time: the
 * renderer sent only the next one of each.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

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
const local = (at: string) => new Date(at).getTime();

const reminder = (date: string, time: string, over = {}) => ({
  id: `habit/ws/h/${time}|${date}|${time}|0`,
  title: 'Medicine',
  body: 'Due now',
  atMs: local(`${date}T${time}`),
  days: '1111111',
  ...over,
});

let rings: Date[];
const pad = (n: number) => String(n).padStart(2, '0');
/** "01-15 09:00", local time. */
const rang = () =>
  rings.map(
    d =>
      `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  );

const zone = process.env.TZ;
beforeEach(() => {
  h.dir = fs.mkdtempSync(join(tmpdir(), 'atlas-reminders-'));
  process.env.TZ = 'Europe/Berlin';
  vi.useFakeTimers();
  // A Thursday.
  vi.setSystemTime(local('2026-12-24T08:00'));
  rings = [];
  h.shown.mockImplementation(() => {
    rings.push(new Date());
    return { close: vi.fn() };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  fs.rmSync(h.dir, { recursive: true, force: true });
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const passDays = (days: number) => vi.advanceTimersByTime(days * DAY);

it('rings for months at the same clock time, also across summer time', async () => {
  vi.setSystemTime(local('2027-02-15T08:00'));
  const app = await startApp();
  await sync(app, [
    reminder('2027-02-15', '09:00'),
    reminder('2027-02-15', '21:00'),
  ]);
  vi.advanceTimersByTime(local('2027-04-26T08:00') - Date.now());
  expect(rings).toHaveLength(140);
  expect(new Set(rang().map(at => at.slice(6)))).toEqual(
    new Set(['09:00', '21:00'])
  );
  expect(rang().at(-1)).toBe('04-25 21:00');
  expect(app.isTesseraFocusKeepAlive()).toBe(true);
  // What was shown long ago is not kept.
  const file = join(h.dir, 'tessera-reminders.json');
  expect(JSON.parse(fs.readFileSync(file, 'utf8')).length).toBeLessThan(6);
});

it('keeps its free days', async () => {
  await sync(await startApp(), [
    reminder('2026-12-24', '09:00', { days: '1111100' }),
  ]);
  passDays(8);
  expect(rang()).toEqual([
    '12-24 09:00',
    '12-25 09:00',
    '12-28 09:00',
    '12-29 09:00',
    '12-30 09:00',
    '12-31 09:00',
  ]);
});

it('rings again every day until the same end', async () => {
  await sync(await startApp(), [
    reminder('2026-12-24', '23:00', {
      everyMin: 20,
      untilMs: local('2026-12-25T00:00'),
    }),
  ]);
  passDays(3);
  expect(rang()).toHaveLength(9);
  expect(rang().slice(-3)).toEqual([
    '12-26 23:00',
    '12-26 23:20',
    '12-26 23:40',
  ]);
});

it('a daily todo that starts in two months waits until then', async () => {
  await sync(await startApp(), [reminder('2027-02-20', '09:00')]);
  vi.advanceTimersByTime(local('2027-02-21T10:00') - Date.now());
  expect(rang()).toEqual(['02-20 09:00', '02-21 09:00']);
});

it('goes on after the computer was off for two weeks', async () => {
  await sync(await startApp(), [reminder('2026-12-24', '09:00')]);
  vi.setSystemTime(local('2027-01-08T10:00'));
  const app = await startApp();
  app.restoreTaskReminders();
  // Today's is an hour late, those before it are too old to show.
  expect(rang()).toEqual(['01-08 10:00']);
  passDays(1);
  expect(rang()).toEqual(['01-08 10:00', '01-09 09:00']);
});

it('snooze moves one date only', async () => {
  const app = await startApp();
  await sync(app, [reminder('2026-12-24', '09:00')]);
  vi.advanceTimersByTime(HOUR + MIN);
  const atMs = local('2026-12-24T09:11');
  await sync(app, [
    reminder('2026-12-24', '09:00', {
      id: `habit/ws/h/09:00|2026-12-24|09:00|0|snoozed${atMs}`,
      atMs,
    }),
    reminder('2026-12-25', '09:00'),
  ]);
  passDays(2);
  expect(rang()).toEqual([
    '12-24 09:00',
    '12-24 09:11',
    '12-25 09:00',
    '12-26 09:00',
  ]);
});

it('a deleted one that rang today does not come again', async () => {
  const app = await startApp();
  await sync(app, [reminder('2026-12-24', '09:00')]);
  passDays(1 / 12);
  await sync(app, []);
  passDays(3);
  expect(rang()).toEqual(['12-24 09:00']);
});

it('follows the clock into another time zone', async () => {
  await sync(await startApp(), [reminder('2026-12-24', '09:00')]);
  passDays(1);
  process.env.TZ = 'America/New_York';
  passDays(3);
  const later = rings.slice(1).map(d => d.toISOString().slice(5, 16));
  expect(later).toEqual(['12-25T14:00', '12-26T14:00', '12-27T14:00']);
});

it('a start with a clock that is a year ahead does not end it', async () => {
  await sync(await startApp(), [reminder('2026-12-24', '09:00')]);
  vi.setSystemTime(local('2028-01-10T12:00'));
  (await startApp()).restoreTaskReminders();
  rings = [];
  vi.setSystemTime(local('2026-12-24T08:30'));
  (await startApp()).restoreTaskReminders();
  passDays(3);
  // The one of the day counts as shown.
  expect(rang()).toEqual(['12-25 09:00', '12-26 09:00']);
});
