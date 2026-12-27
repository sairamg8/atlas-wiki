import { shiftLocalIsoDate } from '@tessera/core';
import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  daysLabel,
  EVERY_DAY,
  EVERY_WEEKDAY,
  type Habit,
  nextDate,
  partOfDay,
  readHabit,
  tickKey,
  timesOn,
  weekOf,
} from '../habit';
import {
  bestStreak,
  currentStreak,
  dayOf,
  dayShare,
  levelOf,
  percentOf,
  recentShare,
} from '../stats';

/** 24 December 2026 is a Thursday. */
const TODAY = '2026-12-24';

const habit = (
  plans: Record<string, { days?: string; times?: string[] }>,
  done: string[] = []
): Habit =>
  readHabit({
    id: 'h',
    name: 'Walk',
    ...Object.fromEntries(
      Object.entries(plans).map(([from, plan]) => [
        `plan:${from}`,
        { days: EVERY_DAY, times: [], ...plan },
      ])
    ),
    ...Object.fromEntries(done.map(key => [`done:${key}`, true])),
  });
const anyTime = (...dates: string[]) => dates.map(d => tickKey(d, 'any'));
const daysBack = (from: number, to: number) =>
  Array.from({ length: from - to + 1 }, (_, i) =>
    shiftLocalIsoDate(TODAY, i - from)
  );

const streaks = (of: Habit, today: string) => ({
  current: currentStreak(of, today),
  best: bestStreak(of, today),
});

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe('dates', () => {
  test.each(['Europe/Berlin', 'America/New_York', 'America/Santiago'])(
    'D2 no date is skipped or repeated when the clocks change in %s',
    tz => {
      process.env.TZ = tz;
      let date = '2026-01-01';
      const seen = new Set<string>();
      while (date < '2027-01-01') {
        seen.add(date);
        expect(nextDate(date)).toBe(shiftLocalIsoDate(date, 1));
        date = nextDate(date);
      }
      expect(seen.size).toBe(365);
    }
  );

  test('D3 the week across New Year and the one with 29 February', () => {
    expect(weekOf('2027-01-02')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(weekOf('2028-03-01')).toContain('2028-02-29');
  });

  test('D4 a Sunday belongs to the week that began on Monday', () => {
    expect(weekOf('2026-12-27')[0]).toBe('2026-12-21');
    expect(weekOf('2026-12-28')[0]).toBe('2026-12-28');
  });

  test('D5 a tick for tomorrow shows as done and does not count yet', () => {
    const early = habit({ [TODAY]: {} }, anyTime('2026-12-25'));
    expect(dayOf(early, '2026-12-25', TODAY).state).toBe('done');
    expect(streaks(early, TODAY)).toEqual({ current: 0, best: 0 });
    expect(streaks(early, '2026-12-25').current).toBe(1);
  });
});

describe('schedule', () => {
  test('P1 days before the habit was made are not missed', () => {
    const fresh = habit({ [TODAY]: {} });
    expect(dayOf(fresh, '2026-12-23', TODAY).state).toBe('none');
    expect(dayOf(fresh, TODAY, TODAY).state).toBe('open');
  });

  test('L4 times that were over when the habit was made are not missed', () => {
    const DAY = '2026-12-23';
    const made = (times: string[], done: string[] = []) => ({
      ...habit(
        { [DAY]: { times } },
        done.map(time => tickKey(DAY, time))
      ),
      createdAt: new Date(`${DAY}T15:00`).getTime(),
    });
    const three = ['09:00', '14:00', '21:00'];
    // On the day itself they can still be ticked.
    expect(dayOf(made(three), DAY, DAY)).toMatchObject({
      state: 'open',
      times: three.map(time => ({ time, done: false })),
    });
    const evening = made(three, ['21:00']);
    expect(dayOf(evening, DAY, TODAY)).toEqual({
      state: 'done',
      times: [{ time: '21:00', done: true }],
      // A tick there that was taken away by mistake can be put back.
      all: three.map(time => ({ time, done: time === '21:00' })),
      done: 1,
    });
    expect(percentOf(recentShare(evening, TODAY))).toBe(100);
    expect(streaks(evening, TODAY)).toEqual({ current: 1, best: 1 });
    // One that was ticked all the same counts, and the evening can be missed.
    const morning = made(three, ['09:00']);
    expect(dayOf(morning, DAY, TODAY)).toMatchObject({
      state: 'part',
      done: 1,
    });
    expect(recentShare(morning, TODAY)).toEqual({ done: 1, due: 2 });
    expect(dayOf(made(three), DAY, TODAY).state).toBe('missed');
    // Nothing was left of that day.
    expect(dayOf(made(['09:00']), DAY, TODAY).state).toBe('none');
    expect(percentOf(recentShare(made(['09:00']), TODAY))).toBe(null);
    // Any time of the day is still to come.
    expect(dayOf(made([]), DAY, TODAY).state).toBe('missed');
  });

  test('P2 a changed schedule leaves the past as it was', () => {
    // Every day until the 21st, then only on Sundays.
    const changed = habit(
      { '2026-12-14': {}, '2026-12-22': { days: '0000001' } },
      anyTime('2026-12-19', '2026-12-20', '2026-12-21')
    );
    expect(dayOf(changed, '2026-12-18', TODAY).state).toBe('missed');
    expect(dayOf(changed, '2026-12-23', TODAY).state).toBe('none');
    expect(streaks(changed, TODAY).current).toBe(3);
  });

  test('P5 times are sorted and each is there once', () => {
    const times = ['21:00', '09:00', '21:00'];
    expect(timesOn(habit({ [TODAY]: { times } }), TODAY)).toEqual([
      '09:00',
      '21:00',
    ]);
  });

  test('P7 broken data gives an empty habit', () => {
    const broken = readHabit({
      id: 'x',
      name: 5,
      leadMin: 'soon',
      everyMin: 0,
      'plan:2026-13-40': { days: EVERY_DAY, times: [] },
      'plan:2026-12-01': { days: '0000000', times: [] },
      'plan:2026-12-02': null,
      'plan:2026-12-03': { days: EVERY_DAY, times: ['25:00', 7] },
      'snooze:09:00': 'later',
      'done:nonsense': true,
    });
    expect(broken).toMatchObject({ name: '', leadMin: null, everyMin: null });
    expect(broken.plans).toEqual([
      { from: '2026-12-03', days: EVERY_DAY, times: [] },
    ]);
    const none = readHabit({ id: 'y' });
    expect(dayOf(none, TODAY, TODAY).state).toBe('none');
    expect(streaks(none, TODAY)).toEqual({ current: 0, best: 0 });
  });

  test('P7 a plan from the year 1 does not keep the page busy', () => {
    const ancient = habit({ '0001-01-01': {} });
    const has = vi.spyOn(ancient.done as Set<string>, 'has');
    expect(streaks(ancient, TODAY).best).toBe(0);
    expect(has.mock.calls.length).toBeLessThan(4000);
  });

  test('labels', () => {
    expect(daysLabel(EVERY_WEEKDAY)).toBe('Every weekday');
    expect(daysLabel('0000001')).toBe('Every Sunday');
    expect(daysLabel('1010100')).toBe('Mon, Wed, Fri');
    expect(['11:59', '12:00', '17:00', 'any'].map(partOfDay)).toEqual([
      'Morning',
      'Afternoon',
      'Evening',
      'Any time',
    ]);
  });
});

describe('streak, rate and totals', () => {
  const start = { '2026-12-01': {} };

  test('S1 an open today does not break the streak', () => {
    const walk = habit(start, anyTime(...daysBack(3, 1)));
    expect(streaks(walk, TODAY).current).toBe(3);
    expect(
      streaks(habit(start, anyTime(...daysBack(3, 0))), TODAY).current
    ).toBe(4);
  });

  test('S2 a weekday habit keeps its streak over the weekend', () => {
    const work = habit(
      { '2026-12-01': { days: EVERY_WEEKDAY } },
      anyTime('2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23')
    );
    expect(streaks(work, TODAY).current).toBe(4);
  });

  test('S3 a missed day breaks the streak and a late tick heals it', () => {
    const dates = daysBack(5, 1);
    const missed = habit(start, anyTime(...dates.filter((_, i) => i !== 2)));
    expect(streaks(missed, TODAY)).toEqual({ current: 2, best: 2 });
    expect(streaks(habit(start, anyTime(...dates)), TODAY).current).toBe(5);
  });

  test('S4 two of three ticks are not a done day', () => {
    const times = ['09:00', '14:00', '21:00'];
    const ticks = (date: string, n: number) =>
      times.slice(0, n).map(time => tickKey(date, time));
    const medicine = habit({ '2026-12-22': { times } }, [
      ...ticks('2026-12-22', 3),
      ...ticks('2026-12-23', 2),
      ...ticks(TODAY, 1),
    ]);
    expect(dayOf(medicine, '2026-12-23', TODAY)).toMatchObject({
      state: 'part',
      done: 2,
    });
    expect(streaks(medicine, TODAY)).toEqual({ current: 0, best: 1 });
    // 3 + 2 of 6, and today's one tick of one.
    expect(recentShare(medicine, TODAY)).toEqual({ done: 6, due: 7 });
  });

  test('S5 the best streak is never lower than the current one', () => {
    const walk = habit(start, anyTime(...daysBack(20, 10), ...daysBack(8, 0)));
    expect(streaks(walk, TODAY)).toEqual({ current: 9, best: 11 });
    const all = habit(start, anyTime(...daysBack(23, 0)));
    expect(streaks(all, TODAY)).toEqual({ current: 24, best: 24 });
  });

  test('S6 a new habit has no rate yet', () => {
    expect(percentOf(recentShare(habit({ [TODAY]: {} }), TODAY))).toBe(null);
  });

  test('S7 today counts only what is ticked', () => {
    const since = { '2026-12-22': {} };
    const before = habit(since, anyTime('2026-12-22', '2026-12-23'));
    expect(percentOf(recentShare(before, TODAY))).toBe(100);
    const after = habit(since, anyTime('2026-12-22', TODAY));
    expect(recentShare(after, TODAY)).toEqual({ done: 2, due: 3 });
  });

  test('S8 a day with nothing scheduled is not a full day', () => {
    const sunday = habit({ '2026-12-01': { days: '0000001' } });
    const share = dayShare([sunday], TODAY, TODAY);
    expect(share).toEqual({ done: 0, due: 0 });
    expect(percentOf(share)).toBe(null);
    expect(levelOf(share)).toBe(0);
  });

  test('the colour follows the share of the day', () => {
    const levels = [0, 1, 2, 3, 4, 5].map(done => levelOf({ done, due: 5 }));
    expect(levels).toEqual([0, 1, 2, 2, 3, 4]);
  });

  test('S9 ten years of a daily habit are counted in one pass', () => {
    const dates = daysBack(3650, 0);
    const old = habit({ [dates[0]]: {} }, anyTime(...dates));
    // Counts instead of a stopwatch: a busy computer would fail that.
    const has = vi.spyOn(old.done as Set<string>, 'has');
    expect(currentStreak(old, TODAY)).toBe(3651);
    expect(has).toHaveBeenCalledTimes(3651);
    expect(bestStreak(old, TODAY)).toBe(3651);
    expect(has).toHaveBeenCalledTimes(2 * 3651);
  });
});
