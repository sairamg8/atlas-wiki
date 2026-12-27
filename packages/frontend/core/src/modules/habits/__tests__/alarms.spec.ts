// @vitest-environment happy-dom
import {
  addHabitPresses,
  onHabitReminders,
  waitingHabitPresses,
} from '@tessera/module/services/habitReminders';
import { LiveData } from '@toeverything/infra';
import { beforeEach, expect, test, vi } from 'vitest';
import { applyUpdate, encodeStateAsUpdate } from 'yjs';

import { connectHabitAlarms, takeNewRings } from '../alarms';
import { allHabitAlerts, saveCopy } from '../alerts';
import { EVERY_DAY, type Habit, readHabit } from '../habit';
import { device, draft } from './device';

const TODAY = '2026-12-24';
const MIN = 60_000;
const nine = new Date(`${TODAY}T09:00`).getTime();
const NOW = nine - 60 * MIN;
const habit = (fields: Record<string, unknown> = {}) =>
  readHabit({
    id: 'h',
    name: 'Medicine',
    leadMin: 0,
    [`plan:${TODAY}`]: { days: EVERY_DAY, times: ['09:00'] },
    ...fields,
  });

/** The parts of HabitsService that alarms use. */
function workspace(habits: Habit[], loading = false) {
  return {
    habits$: new LiveData(habits),
    isLoading$: new LiveData(loading),
    tick: vi.fn(),
    snooze: vi.fn(),
  };
}
const press = (workspaceId: string, action: 'done' | 'snooze' = 'done') => ({
  id: `habit/${workspaceId}/h/09:00|2026-12-23|09:00|0`,
  action,
  ...(action === 'snooze' ? { untilMs: 5 } : {}),
});

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});

test('R2 the alarms stay while the workspace is loading', () => {
  saveCopy('ws', [habit()]);
  const service = workspace([], true);
  const stop = connectHabitAlarms('ws', service);
  expect(allHabitAlerts(null, [], NOW)).toHaveLength(1);
  service.isLoading$.next(false);
  expect(allHabitAlerts(null, [], NOW)).toHaveLength(0);
  stop();
});

test('tells the host about every change', () => {
  const changed = vi.fn();
  const off = onHabitReminders(changed);
  const service = workspace([habit()]);
  const stop = connectHabitAlarms('ws', service);
  const calls = changed.mock.calls.length;
  service.habits$.next([habit({ name: 'Vitamins' })]);
  expect(changed.mock.calls.length).toBe(calls + 1);
  expect(allHabitAlerts(null, [], NOW)[0].title).toBe('Vitamins');
  stop();
  off();
});

test("R5 Done on yesterday's alarm ticks yesterday, also with the page open", () => {
  const service = workspace([habit()]);
  const stop = connectHabitAlarms('ws', service);
  addHabitPresses([press('ws')]);
  expect(service.tick.mock.calls).toEqual([['h', '2026-12-23', '09:00', true]]);
  addHabitPresses([press('ws', 'snooze')]);
  expect(service.snooze.mock.calls).toEqual([['h', '09:00', 5]]);
  stop();
});

test('R6 a press waits until its workspace is loaded, and counts once', () => {
  const home = workspace([habit()]);
  const stopHome = connectHabitAlarms('home', home);
  addHabitPresses([press('work')]);
  expect(home.tick).not.toHaveBeenCalled();
  expect(waitingHabitPresses()).toHaveLength(1);
  stopHome();

  const work = workspace([], true);
  const stopWork = connectHabitAlarms('work', work);
  expect(work.tick).not.toHaveBeenCalled();
  work.habits$.next([habit()]);
  work.isLoading$.next(false);
  expect(work.tick).toHaveBeenCalledOnce();
  expect(waitingHabitPresses()).toEqual([]);
  stopWork();
  connectHabitAlarms('work', work)();
  expect(work.tick).toHaveBeenCalledOnce();
});

test('HA22 Snooze waits for a closed workspace and applies once', () => {
  const work = workspace([habit()], true);
  addHabitPresses([press('work', 'snooze')]);
  const stop = connectHabitAlarms('work', work);
  expect(work.snooze).not.toHaveBeenCalled();
  work.isLoading$.next(false);
  expect(work.snooze).toHaveBeenCalledWith('h', '09:00', 5);
  stop();
  connectHabitAlarms('work', work)();
  expect(work.snooze).toHaveBeenCalledOnce();
  expect(waitingHabitPresses()).toEqual([]);
});

test('R17 a press in another tab of the desktop app counts at once', () => {
  const service = workspace([habit()]);
  const stop = connectHabitAlarms('ws', service);
  // What this tab sees of the other one: the new value, and an event.
  const otherTab = (key: string, value: unknown) => {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new StorageEvent('storage', { key }));
  };
  otherTab('atlas_habit_presses_v1', [press('home'), press('ws')]);
  expect(service.tick.mock.calls).toEqual([['h', '2026-12-23', '09:00', true]]);
  expect(waitingHabitPresses()).toEqual([press('home')]);
  stop();
  otherTab('atlas_habit_presses_v1', [press('ws')]);
  expect(service.tick).toHaveBeenCalledOnce();
});

test('R14 an alarm is shown once, not after a reload and not hours later', () => {
  const alerts = [{ id: 'a', atMs: nine, title: '', body: '', since: TODAY }];
  expect(takeNewRings(alerts, nine - MIN)).toEqual([]);
  expect(takeNewRings(alerts, nine + 5)).toEqual(alerts);
  expect(takeNewRings(alerts, nine + 15_000)).toEqual([]);
  // Closed from 08:00 to 09:05, and from 08:00 to 11:00.
  localStorage.setItem('atlas_habit_alarms_shown_v1', String(NOW));
  expect(takeNewRings(alerts, nine + 5 * MIN)).toEqual(alerts);
  localStorage.setItem('atlas_habit_alarms_shown_v1', String(NOW));
  expect(takeNewRings(alerts, nine + 120 * MIN)).toEqual([]);
  // The very first start, and a clock that was set back.
  localStorage.clear();
  expect(takeNewRings(alerts, nine + MIN)).toEqual([]);
  localStorage.setItem('atlas_habit_alarms_shown_v1', String(nine + 1e9));
  expect(takeNewRings(alerts, nine - 5)).toEqual([]);
  expect(takeNewRings(alerts, nine + 5)).toEqual(alerts);
});

test('an alarm that rings again is shown at each ring', () => {
  const untilMs = nine + 35 * MIN;
  const every = { id: 'a', atMs: nine, title: '', body: '', since: TODAY };
  const alerts = [{ ...every, everyMin: 10, untilMs }];
  const shown = [];
  for (let at = NOW; at < untilMs; at += 15_000)
    shown.push(...takeNewRings(alerts, at));
  expect(shown).toHaveLength(4);
});

test('HA20 deleting on one device clears alarms after an offline tick on another', () => {
  const a = device();
  const b = device();
  const id = a.service.add(draft(), TODAY);
  applyUpdate(b.doc, encodeStateAsUpdate(a.doc));
  const stop = connectHabitAlarms('ws', b.service);
  try {
    a.service.remove(id);
    b.service.tick(id, TODAY, '09:00', true);
    expect(allHabitAlerts(null, [], NOW).length).toBeGreaterThan(0);
    applyUpdate(a.doc, encodeStateAsUpdate(b.doc));
    applyUpdate(b.doc, encodeStateAsUpdate(a.doc));
    expect(a.service.habits$.value).toEqual([]);
    expect(b.service.habits$.value).toEqual([]);
    expect(allHabitAlerts(null, [], NOW)).toEqual([]);
  } finally {
    stop();
  }
});
