// @vitest-environment happy-dom
import {
  habitReminders,
  setHabitReminders,
  waitingHabitPresses,
} from '@tessera/module/services/habitReminders';
import { consumeReminderActions } from '@tessera/module/services/native/taskReminderBridge';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** The phone keeps the presses on its notifications until the app takes them. */
const phone = vi.hoisted(() => ({ queue: [] as object[] }));
vi.mock(
  '@tessera/module/services/native/tauriAndroidAdapter',
  async original => ({
    ...(await original<object>()),
    getTauriAndroidRaw: () => ({
      consumeReminderActionsJson: () => JSON.stringify(phone.queue.splice(0)),
    }),
  })
);

import { connectHabitAlarms, takeNewRings } from '../alarms';
import { allHabitAlerts, saveCopy } from '../alerts';
import { tickKey } from '../habit';
import { device, draft } from './device';

const TODAY = '2026-12-24';
const at = (time: string) => new Date(`${TODAY}T${time}`).getTime();
const press = (habit: string, time: string, untilMs?: number) => ({
  id: `habit/${habit}/${time}|${TODAY}|${time}|0`,
  action: untilMs ? 'snooze' : 'done',
  ...(untilMs ? { untilMs } : {}),
});
const todo = { id: `todo|${TODAY}|10:00|0`, action: 'done' };

/** localStorage as in a browser: full, so a value can change or shrink but not grow. */
const data = new Map<string, string>();
let full = false;
beforeEach(() => {
  data.clear();
  full = false;
  vi.useFakeTimers({ now: at('08:00'), toFake: ['Date'] });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full && value.length > (data.get(key)?.length ?? -1))
        throw new DOMException('full', 'QuotaExceededError');
      data.set(key, value);
    },
  });
  setHabitReminders(now => allHabitAlerts(null, waitingHabitPresses(), now));
});
afterEach(() => {
  setHabitReminders(() => []);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
/** The alarms of today that the phone gets. */
const alarms = (now: number) =>
  habitReminders(now)
    .filter(alarm => alarm.id.includes(`|${TODAY}|`))
    .map(alarm => [
      alarm.title,
      new Date(alarm.atMs).toTimeString().slice(0, 5),
    ]);

test('R18 Done and Snooze from the phone count, also with a full localStorage', () => {
  const { service, one } = device();
  const id = service.add(draft(), TODAY);
  const stop = connectHabitAlarms('ws', service);
  saveCopy('work', [{ ...one(), id: 'w', name: 'Work' }]);
  full = true;

  const later = at('21:10');
  vi.setSystemTime(at('21:01'));
  phone.queue = [
    press(`ws/${id}`, '09:00'),
    press(`ws/${id}`, '21:00', later),
    todo,
    press('work/w', '21:00'),
  ];
  expect(consumeReminderActions()).toEqual([todo]);
  expect(one().done).toEqual(new Set([tickKey(TODAY, '09:00')]));
  expect(one().snoozed.get('21:00')).toBe(later);
  // The phone replaces its alarms with these.
  expect(alarms(at('21:01'))).toEqual([['Medicine', '21:10']]);
  stop();

  // The other workspace is opened later.
  const work = device();
  const tick = vi.spyOn(work.service, 'tick');
  connectHabitAlarms('work', work.service)();
  expect(tick.mock.calls).toEqual([['w', TODAY, '21:00', true]]);
  expect(waitingHabitPresses()).toEqual([]);
});

test('R18 what did not fit is saved once there is room again', () => {
  const { service, one } = device();
  service.add(draft(), TODAY);
  full = true;
  saveCopy('ws', [one()]);
  phone.queue = [press('work/w', '09:00')];
  consumeReminderActions();
  expect(data.size).toBe(0);
  full = false;
  saveCopy('home', []);
  phone.queue = [press('work/w', '21:00')];
  consumeReminderActions();
  expect(JSON.parse(data.get('atlas_habit_copies_v1')!)).toMatchObject({
    ws: [{ name: 'Medicine' }],
    home: [],
  });
  expect(JSON.parse(data.get('atlas_habit_presses_v1')!)).toHaveLength(2);
  expect(waitingHabitPresses()).toHaveLength(2);
});

test('L15 an alarm inside the app is shown once, also with a full localStorage', () => {
  full = true;
  const alarm = {
    id: 'a',
    atMs: at('09:00'),
    title: '',
    body: '',
    since: TODAY,
  };
  expect(takeNewRings([alarm], at('08:59'))).toEqual([]);
  expect(takeNewRings([alarm], at('09:01'))).toEqual([alarm]);
  expect(takeNewRings([alarm], at('09:02'))).toEqual([]);
});
