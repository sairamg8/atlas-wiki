import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { habitAlerts } from '../alerts';
import { currentStreak, dayOf } from '../stats';
import { at, device, draft } from './device';

// L14: an edit in the afternoon gives a habit a time that is over already.
const YESTERDAY = '2026-12-23';
const TODAY = '2026-12-24';
const TOMORROW = '2026-12-25';
const clock = (time: string, date = TODAY) => {
  const now = new Date(`${date}T${time}`).getTime();
  vi.setSystemTime(now);
  return now;
};
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

/** Made yesterday, with "Ring again". It is 15:00 the day after. */
function habit(...times: string[]) {
  clock('00:00', YESTERDAY);
  const { service, one } = device();
  const id = service.add(draft({ times: at(...times) }), YESTERDAY);
  clock('15:00');
  return {
    one,
    set: (...next: string[]) => service.edit(id, { times: at(...next) }, TODAY),
    edit: (days: string) => service.edit(id, { days }, TODAY),
    tick: (time: string) => service.tick(id, TODAY, time, true),
    /** "date time" of all alarms that ring now. */
    ringing: () =>
      habitAlerts('ws', [one()], Date.now())
        .filter(alarm => alarm.atMs <= Date.now())
        .map(alarm => alarm.id.split('|').slice(1, 3).join(' ')),
    missed: () =>
      dayOf(one(), TODAY, TOMORROW)
        .times.filter(t => !t.done)
        .map(t => t.time),
  };
}

test('a new time that is over is quiet and not missed today', () => {
  const { one, set, tick, ringing, missed } = habit('21:00');
  set('08:00', '21:00');
  expect(ringing()).toEqual([]);
  tick('21:00');
  expect(missed()).toEqual([]);
  expect(currentStreak(one(), TOMORROW)).toBe(1);
  // It can be ticked today, and from tomorrow on it is like the others.
  expect(dayOf(one(), TODAY, TODAY).times).toHaveLength(2);
  tick('08:00');
  expect(dayOf(one(), TODAY, TOMORROW).done).toBe(2);
  clock('08:05', TOMORROW);
  expect(ringing()).toEqual([`${TOMORROW} 08:00`]);
  expect(dayOf(one(), TOMORROW, '2026-12-26').state).toBe('missed');
});

test('H7 a flight to the west does not turn the first day into a missed one', () => {
  clock('12:00', YESTERDAY);
  const { service, one } = device();
  const id = service.add(draft({ times: at('09:00', '21:00') }), YESTERDAY);
  service.tick(id, YESTERDAY, '21:00', true);
  expect(dayOf(one(), YESTERDAY, TODAY).state).toBe('done');
  // The moment when it was made is 02:30 in New York.
  const there = {
    ...one(),
    createdAt: new Date(`${YESTERDAY}T02:30`).getTime(),
  };
  expect(dayOf(there, YESTERDAY, TODAY).state).toBe('done');
});

test('a time that was there before still rings and is missed', () => {
  const { set, ringing, missed } = habit('09:00', '21:00');
  set('09:00', '10:00', '21:00');
  expect(ringing()).toEqual([`${TODAY} 09:00`]);
  expect(missed()).toEqual(['09:00', '21:00']);
});

test('a second edit on the day keeps it quiet', () => {
  const { set, ringing, missed } = habit('21:00');
  set('08:00', '21:00');
  clock('16:00');
  set('08:00', '17:00', '21:00');
  expect(ringing()).toEqual([]);
  expect(missed()).toEqual(['17:00', '21:00']);
  // 17:00 was still to come when it was added.
  clock('17:05');
  set('08:00', '17:00', '22:00');
  expect(ringing()).toEqual([`${TODAY} 17:00`]);
  expect(missed()).toEqual(['17:00', '22:00']);
});

test('the same when today becomes a day of the habit', () => {
  const { edit, ringing, missed } = habit('09:00', '21:00');
  edit('1110111'); // not on Thursdays
  expect(missed()).toEqual([]);
  edit('1111111');
  expect(ringing()).toEqual([]);
  expect(missed()).toEqual(['21:00']);
});
