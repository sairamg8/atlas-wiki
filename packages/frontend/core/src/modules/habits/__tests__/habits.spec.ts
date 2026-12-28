import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { encodeStateAsUpdate } from 'yjs';

import {
  EVERY_DAY,
  type Habit,
  type HabitDraft,
  tickKey,
  timesOn,
} from '../habit';
import { currentStreak, dayOf } from '../stats';
import { at, device, draft } from './device';

const TODAY = '2026-12-24';
const YESTERDAY = '2026-12-23';

// Habits are made early in the morning of the first day.
const MADE = new Date(`${YESTERDAY}T00:00`).getTime();
beforeEach(() => void vi.useFakeTimers({ now: MADE, toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

describe('one device', () => {
  test('adds, reads back and lists the oldest first', () => {
    const { service, one } = device();
    service.add(draft({ name: '  Medicine ', notes: ' with water ' }), TODAY);
    expect(one()).toMatchObject({
      name: 'Medicine',
      notes: 'with water',
      leadMin: 0,
      everyMin: 10,
      plans: [{ from: TODAY, days: EVERY_DAY, times: ['09:00', '21:00'] }],
    });
    vi.setSystemTime(MADE + 1);
    service.add(draft({ name: 'Walk', leadMin: null, everyMin: null }), TODAY);
    expect(service.habits$.value.map(h => h.name)).toEqual([
      'Medicine',
      'Walk',
    ]);
    expect(service.habits$.value[1]).toMatchObject({
      leadMin: null,
      everyMin: null,
    });
  });

  test('ticks and unticks one time of one day', () => {
    const { service, one } = device();
    const id = service.add(draft(), YESTERDAY);
    service.tick(id, TODAY, '09:00', true);
    expect(dayOf(one(), TODAY, TODAY).state).toBe('part');
    expect(dayOf(one(), YESTERDAY, TODAY).state).toBe('missed');
    service.tick(id, TODAY, '21:00', true);
    expect(dayOf(one(), TODAY, TODAY).state).toBe('done');
    service.tick(id, TODAY, '21:00', false);
    expect(dayOf(one(), TODAY, TODAY).state).toBe('part');
  });

  test('P2 a new schedule starts today', () => {
    const { service, one } = device();
    const id = service.add(draft(), YESTERDAY);
    service.edit(id, draft({ times: at('12:00') }), TODAY);
    expect(timesOn(one(), YESTERDAY)).toEqual(['09:00', '21:00']);
    expect(timesOn(one(), TODAY)).toEqual(['12:00']);
  });

  test('P3 of two changes on one day the last one counts', () => {
    const { service, one } = device();
    const id = service.add(draft(), YESTERDAY);
    service.edit(id, draft({ times: at('12:00') }), TODAY);
    service.edit(id, draft({ times: at('13:00') }), TODAY);
    expect(timesOn(one(), TODAY)).toEqual(['13:00']);
    expect(one().plans).toHaveLength(2);
  });

  test('a change replaces a schedule made on a device that was in tomorrow', () => {
    const { service, one } = device();
    const id = service.add(draft(), YESTERDAY);
    service.edit(id, draft({ times: at('12:00') }), '2026-12-25');
    service.edit(id, draft({ times: at('13:00') }), TODAY);
    expect(timesOn(one(), '2026-12-25')).toEqual(['13:00']);
  });

  test("P4 a moved time takes today's tick along, also when two swap", () => {
    const { service, one } = device();
    const id = service.add(draft(), YESTERDAY);
    service.tick(id, YESTERDAY, '09:00', true);
    service.tick(id, TODAY, '09:00', true);
    service.edit(
      id,
      draft({
        times: [
          { was: '09:00', time: '21:00' },
          { was: '21:00', time: '09:00' },
        ],
      }),
      TODAY
    );
    expect(one().done).toEqual(
      new Set([tickKey(YESTERDAY, '09:00'), tickKey(TODAY, '21:00')])
    );
    service.edit(
      id,
      draft({ times: [{ time: '09:00' }, { was: '21:00', time: '21:30' }] }),
      TODAY
    );
    expect(dayOf(one(), TODAY, TODAY).times).toEqual([
      { time: '09:00', done: false },
      { time: '21:30', done: true },
    ]);
  });

  describe('L2 a finished day stays finished', () => {
    const TOMORROW = '2026-12-25';
    /** Everything of yesterday and today is ticked. */
    const finished = (...times: string[]) => {
      const { service, one } = device();
      const id = service.add(draft({ times: at(...times) }), YESTERDAY);
      for (const day of [YESTERDAY, TODAY])
        for (const time of times.length ? times : ['any'])
          service.tick(id, day, time, true);
      const edit = (change: Partial<HabitDraft>) =>
        service.edit(id, draft({ times: at(...times), ...change }), TODAY);
      return { service, one, id, edit };
    };
    const kept = (one: () => Habit) => {
      expect(dayOf(one(), TODAY, TODAY).state).toBe('done');
      expect(currentStreak(one(), TODAY)).toBe(2);
    };

    test.each([
      ['a time for one of any time', [], ['09:00']],
      ['a time added in the evening', ['09:00'], ['09:00', '21:00']],
      ['all times removed', ['09:00', '21:00'], []],
      ['a time replaced by a new row', ['09:00'], ['10:00']],
    ])('%s', (_, before, after) => {
      const { one, edit } = finished(...before);
      edit({ times: at(...after) });
      kept(one);
      expect(timesOn(one(), TOMORROW)).toEqual(after.length ? after : ['any']);
    });

    test('a time removed and added again', () => {
      const { one, edit } = finished('09:00');
      edit({ times: [] });
      edit({ times: at('09:00') });
      kept(one);
      expect(timesOn(one(), TOMORROW)).toEqual(['09:00']);
    });

    test('a time moved, and days without today', () => {
      const { one, edit } = finished('09:00');
      edit({ times: [{ was: '09:00', time: '10:00' }], days: '0000001' });
      kept(one);
      expect(timesOn(one(), '2026-12-27')).toEqual(['10:00']);
    });

    test('one that is ticked off again starts its new schedule today', () => {
      const { service, one, id, edit } = finished('09:00');
      edit({ times: at('12:00') });
      service.tick(id, TODAY, '09:00', false);
      edit({ times: at('13:00') });
      expect(timesOn(one(), TODAY)).toEqual(['13:00']);
      expect(timesOn(one(), TOMORROW)).toEqual(['13:00']);
    });

    test('the days for tomorrow start today once a tick is taken back', () => {
      const { service, one, id } = finished('09:00');
      service.tick(id, TODAY, '09:00', false);
      service.edit(id, { days: '1111100' }, TODAY);
      service.tick(id, TODAY, '09:00', true);
      service.edit(id, { days: '1111110' }, TODAY);
      service.tick(id, TODAY, '09:00', false);
      service.edit(id, { times: at('12:00') }, TODAY);
      expect(one().plans.at(-1)).toMatchObject({
        from: TODAY,
        days: '1111110',
        times: ['12:00'],
      });
    });

    test('the same edit twice writes nothing new', () => {
      const { one, edit } = finished('09:00');
      edit({ times: at('12:00') });
      const { plans } = one();
      edit({ times: at('12:00') });
      expect(one().plans).toEqual(plans);
      expect(plans.map(plan => plan.from)).toEqual([YESTERDAY, TOMORROW]);
    });
  });

  test('an edit without a change writes nothing', () => {
    const { service, doc } = device();
    const id = service.add(draft(), YESTERDAY);
    const before = encodeStateAsUpdate(doc);
    service.edit(id, draft(), TODAY);
    expect(encodeStateAsUpdate(doc)).toEqual(before);
  });

  test('a removed reminder is gone', () => {
    const { service, one } = device();
    const id = service.add(draft(), TODAY);
    service.edit(id, draft({ leadMin: null, everyMin: null }), TODAY);
    expect(one()).toMatchObject({ leadMin: null, everyMin: null });
  });
});
