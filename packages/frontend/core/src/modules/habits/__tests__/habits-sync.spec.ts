import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { applyUpdate, type Doc as YDoc, encodeStateAsUpdate } from 'yjs';

import { habitAlerts } from '../alerts';
import { planOn } from '../habit';
import { dayOf } from '../stats';
import { device, draft } from './device';

const TODAY = '2026-12-24';
const YESTERDAY = '2026-12-23';
const TOMORROW = '2026-12-25';

/** Both devices get each other's changes. */
function sync(a: { doc: YDoc }, b: { doc: YDoc }) {
  applyUpdate(b.doc, encodeStateAsUpdate(a.doc));
  applyUpdate(a.doc, encodeStateAsUpdate(b.doc));
}

/** Two devices with the same habit, about to go offline. */
function pair() {
  const a = device();
  const b = device();
  const id = a.service.add(draft(), YESTERDAY);
  sync(a, b);
  return { a, b, id };
}

// Habits are made early in the morning of the first day.
const MADE = new Date(`${YESTERDAY}T00:00`).getTime();
beforeEach(() => void vi.useFakeTimers({ now: MADE, toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

test('Y1 ticks of other times and days all stay', () => {
  const { a, b, id } = pair();
  a.service.tick(id, TODAY, '09:00', true);
  b.service.tick(id, TODAY, '21:00', true);
  b.service.tick(id, YESTERDAY, '09:00', true);
  sync(a, b);
  for (const { one } of [a, b]) {
    expect(dayOf(one(), TODAY, TODAY).state).toBe('done');
    expect(dayOf(one(), YESTERDAY, TODAY).done).toBe(1);
  }
});

test('Y2 a tick, a new name and a new schedule all stay', () => {
  const { a, b, id } = pair();
  a.service.tick(id, TODAY, '09:00', true);
  b.service.edit(id, draft({ name: 'Vitamins' }), TODAY);
  a.service.edit(id, draft({ days: '1111100' }), TODAY);
  sync(a, b);
  for (const { one } of [a, b]) {
    expect(one().name).toBe('Vitamins');
    expect(one().plans.at(-1)?.days).toBe('1111100');
    expect(dayOf(one(), TODAY, TODAY).done).toBe(1);
  }
});

test('L5 days from one device and times from the other both stay', () => {
  const { a, b, id } = pair();
  a.service.edit(id, { days: '1111100', name: 'Vitamins' }, TODAY);
  sync(a, b);
  // Its form was open since before that.
  b.service.edit(
    id,
    { times: [{ was: '09:00', time: '10:00' }], notes: 'with water' },
    TODAY
  );
  sync(a, b);
  for (const { one } of [a, b])
    expect(one()).toMatchObject({
      name: 'Vitamins',
      notes: 'with water',
      leadMin: 0,
      everyMin: 10,
      plans: [{}, { from: TODAY, days: '1111100', times: ['10:00'] }],
    });
});

test('Y3 a tick against an untick ends the same on both', () => {
  const { a, b, id } = pair();
  a.service.tick(id, TODAY, '09:00', true);
  sync(a, b);
  a.service.tick(id, TODAY, '09:00', false);
  b.service.tick(id, TODAY, '09:00', false);
  b.service.tick(id, TODAY, '09:00', true);
  sync(a, b);
  expect(a.one().done).toEqual(b.one().done);
});

test('Y4 a deleted habit does not come back by a tick', () => {
  const { a, b, id } = pair();
  a.service.remove(id);
  b.service.tick(id, TODAY, '09:00', true);
  b.service.edit(id, draft({ name: 'Vitamins' }), TODAY);
  sync(a, b);
  expect(a.service.habits$.value).toEqual([]);
  expect(b.service.habits$.value).toEqual([]);
  // Its page or its alarm can still be open.
  b.service.tick(id, TODAY, '21:00', true);
  b.service.snooze(id, '21:00', 5);
  b.service.edit(id, draft(), TODAY);
  expect(b.service.habits$.value).toEqual([]);
});

test('Y6 the ticks and times of a deleted habit are deleted on every device', () => {
  const { a, b, id } = pair();
  a.service.tick(id, TODAY, '09:00', true);
  a.service.snooze(id, '21:00', 5);
  sync(a, b);
  a.service.remove(id);
  sync(a, b);
  for (const { doc } of [a, b])
    expect(doc.getMap(id).toJSON()).toEqual({ id, $$DELETED: true });
});

const MOVED = [{ was: '09:00', time: '09:30' }, { time: '21:00' }];

test('Y7 a tick stays when another device moved its time', () => {
  const { a, b, id } = pair();
  a.service.tick(id, TODAY, '09:00', true);
  b.service.edit(id, { times: MOVED }, TODAY);
  sync(a, b);
  for (const { one } of [a, b])
    expect(dayOf(one(), TODAY, TODAY).times).toEqual([
      { time: '09:30', done: true },
      { time: '21:00', done: false },
    ]);
  // Ticked off it stays open, also when it is moved once more.
  a.service.tick(id, TODAY, '09:30', false);
  sync(a, b);
  expect(dayOf(b.one(), TODAY, TODAY).done).toBe(0);
  b.service.edit(
    id,
    { times: [{ was: '09:30', time: '10:00' }, { time: '21:00' }] },
    TODAY
  );
  sync(a, b);
  for (const { one } of [a, b]) expect(dayOf(one(), TODAY, TODAY).done).toBe(0);
});

test('Y8 days and times that were changed at the same time both stay', () => {
  const { a, b, id } = pair();
  a.service.edit(id, { days: '1111100' }, TODAY);
  b.service.tick(id, TODAY, '09:00', true);
  b.service.edit(id, { times: MOVED }, TODAY);
  sync(a, b);
  for (const { one } of [a, b]) {
    expect(one().plans.at(-1)).toMatchObject({
      from: TODAY,
      days: '1111100',
      times: ['09:30', '21:00'],
    });
    expect(dayOf(one(), TODAY, TODAY).done).toBe(1);
  }
  // The next change of each counts as well.
  b.service.edit(id, { days: '1111110' }, TODAY);
  a.service.edit(id, { times: [{ time: '12:00' }] }, TODAY);
  sync(a, b);
  for (const { one } of [a, b])
    expect(one().plans.at(-1)).toMatchObject({
      days: '1111110',
      times: ['12:00'],
    });
});

/** Both devices have the new days and the new times, on this date and from then on. */
function expectBoth(devices: ReturnType<typeof device>[], date: string) {
  for (const { one } of devices)
    expect(planOn(one(), date)).toMatchObject({
      days: '1111100',
      times: ['09:30', '21:00'],
    });
}

test('HA19 days for tomorrow and times for today both stay', () => {
  const { a, b, id } = pair();
  // Finished here, so the new days start tomorrow. The other device does not know that.
  for (const time of ['09:00', '21:00']) a.service.tick(id, TODAY, time, true);
  a.service.edit(id, { days: '1111100' }, TODAY);
  b.service.edit(id, { times: MOVED }, TODAY);
  sync(a, b);
  expectBoth([a, b], TOMORROW);
  for (const { one } of [a, b])
    expect(dayOf(one(), TODAY, TODAY).state).toBe('done');
});

test('HA19 a schedule from an offline device stays after a newer one', () => {
  for (const [first, second] of [
    [{ days: '1111100' }, { times: MOVED }],
    [{ times: MOVED }, { days: '1111100' }],
  ]) {
    const { a, b, id } = pair();
    a.service.edit(id, first, YESTERDAY);
    b.service.edit(id, second, TODAY);
    // Under its old name: the time may have moved on the other device.
    b.service.tick(id, TODAY, b.one().plans.at(-1)!.times[0], true);
    sync(a, b);
    expectBoth([a, b], TODAY);
    expectBoth([a, b], TOMORROW);
    for (const { one } of [a, b])
      expect(dayOf(one(), TODAY, TODAY).done).toBe(1);
  }
});

test('HA19 a snooze on one device stays when the other one moves that time', () => {
  const { a, b, id } = pair();
  const until = new Date(`${TODAY}T09:40`).getTime();
  a.service.edit(id, { times: MOVED }, TODAY);
  b.service.snooze(id, '09:00', until);
  sync(a, b);
  for (const { one } of [a, b]) {
    expect(one().snoozed.get('09:30')).toBe(until);
    const alerts = habitAlerts('ws', [{ ...one(), leadMin: 0 }], until - 1);
    expect(alerts[0].atMs).toBe(until);
  }
});
