// @vitest-environment happy-dom
import { forHost } from '@tessera/module/services/taskReminders';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  allHabitAlerts,
  habitAlerts,
  saveCopy,
  targetOf as target,
} from '../alerts';
import { EVERY_DAY, type Habit, readHabit } from '../habit';
import { dayOf } from '../stats';

const TODAY = '2026-12-24';
const YESTERDAY = '2026-12-23';
const TOMORROW = '2026-12-25';
const ms = (date: string, time: string) =>
  new Date(`${date}T${time}`).getTime();
const NOW = ms(TODAY, '08:00');

const habit = (fields: Record<string, unknown> = {}): Habit =>
  readHabit({
    id: 'h',
    name: 'Medicine',
    leadMin: 0,
    [`plan:${TODAY}`]: { days: EVERY_DAY, times: ['09:00', '21:00'] },
    ...fields,
  });
const on = (date: string, habits: Habit[], now = NOW) =>
  habitAlerts('ws', habits, now).filter(a => target(a.id).date === date);
const clock = (at: number) => new Date(at).toTimeString().slice(0, 5);

const zone = process.env.TZ;
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe('alarms of a habit', () => {
  test('R15 the next one of each time, with the days it comes again', () => {
    const alerts = habitAlerts('ws', [habit()], NOW);
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toEqual({
      id: 'habit/ws/h/09:00|2026-12-24|09:00|0',
      atMs: ms(TODAY, '09:00'),
      title: 'Medicine',
      body: 'Due now',
      since: TODAY,
      days: EVERY_DAY,
    });
    expect(target(alerts[1].id)).toEqual({
      workspaceId: 'ws',
      habitId: 'h',
      date: TODAY,
      time: '21:00',
    });
  });

  test('R15 a weekly habit always leaves its next alarm behind', () => {
    // 27 December 2026 is a Sunday. Without an alarm the phone cannot make the one after it.
    const sunday = (fields: Record<string, unknown>) =>
      habit({
        [`plan:${TODAY}`]: { days: '0000001', times: ['09:00'] },
        ...fields,
      });
    const next = (of: Habit, now: number) =>
      habitAlerts('ws', [of], now)
        .filter(a => a.atMs > now)
        .map(a => target(a.id).date);
    const ticked = sunday({ 'done:2026-12-27:09:00': true });
    expect(next(ticked, ms('2026-12-27', '10:00'))).toEqual(['2027-01-03']);
    // At 00:30 with an hour before: it rings on Saturday, and next on the Saturday after.
    const night = sunday({
      [`plan:${TODAY}`]: { days: '0000001', times: ['00:30'] },
      leadMin: 60,
    });
    expect(next(night, ms('2026-12-26', '23:40'))).toEqual(['2027-01-03']);
  });

  test('R15 a schedule that ends tomorrow does not come again', () => {
    const changing = habit({
      [`plan:${TOMORROW}`]: { days: EVERY_DAY, times: ['12:00'] },
    });
    expect(
      habitAlerts('ws', [changing], NOW).map(a => [
        target(a.id).date,
        target(a.id).time,
        a.days,
      ])
    ).toEqual([
      [TODAY, '09:00', undefined],
      [TODAY, '21:00', undefined],
      [TOMORROW, '12:00', EVERY_DAY],
    ]);
  });

  test('R4, R8 a tick ends the alarm of that time and day only', () => {
    const ticked = habit({ [`done:${TODAY}:09:00`]: true });
    const left = habitAlerts('ws', [ticked], NOW).map(a => target(a.id));
    expect(left.map(t => `${t.date} ${t.time}`)).toEqual([
      `${TODAY} 21:00`,
      `${TOMORROW} 09:00`,
    ]);
  });

  test('each time is a series of its own for Done on the phone', () => {
    const series = on(TODAY, [habit()]).map(a => a.id.split('|')[0]);
    expect(new Set(series).size).toBe(2);
  });

  test('R9 snooze moves one time, today only', () => {
    const now = ms(TODAY, '09:01');
    const until = ms(TODAY, '09:11');
    const snoozed = habit({
      [`plan:${YESTERDAY}`]: { days: EVERY_DAY, times: ['09:00', '21:00'] },
      'snooze:09:00': until,
    });
    const times = habitAlerts('ws', [snoozed], now).filter(
      a => target(a.id).time === '09:00'
    );
    expect(times[0]).toMatchObject({ atMs: until, body: 'Due at 09:00' });
    expect(times[1].atMs).toBe(ms(TOMORROW, '09:00'));
    // Yesterday's missed 09:00 must not ring together with it.
    expect(times.filter(a => a.atMs === until)).toHaveLength(1);
  });

  test('H6 what was snoozed past midnight still rings, and only once', () => {
    const now = ms(TODAY, '23:56');
    const until = ms(TOMORROW, '00:05');
    const late = habit({
      everyMin: 30,
      [`plan:${YESTERDAY}`]: { days: EVERY_DAY, times: ['23:55'] },
      [`plan:${TODAY}`]: { days: EVERY_DAY, times: ['23:55'] },
      'snooze:23:55': until,
    });
    const ringing = habitAlerts('ws', [late], now).filter(
      a => a.atMs === until
    );
    expect(ringing).toMatchObject([{ untilMs: ms(TOMORROW, '00:35') }]);
    expect(target(ringing[0].id).date).toBe(TODAY);
  });

  test('R10 ringing again stops at the next time and at midnight', () => {
    const every = habit({ everyMin: 10 });
    expect(on(TODAY, [every]).map(a => clock(a.untilMs!))).toEqual([
      '21:00',
      '00:00',
    ]);
    const night = ms(TOMORROW, '00:01');
    expect(on(TODAY, [every], night)).toEqual([]);
  });

  test('L3 a new habit does not ring for times that were over when it was made', () => {
    const made = ms(TODAY, '15:00');
    const fresh = (fields: Record<string, unknown>) =>
      habitAlerts(
        'ws',
        [
          habit({
            createdAt: made,
            [`plan:${TODAY}`]: {
              days: EVERY_DAY,
              times: ['09:00', '14:00', '21:00'],
            },
            ...fields,
          }),
        ],
        made
      ).map(a => `${target(a.id).date} ${target(a.id).time}`);
    const later = [`${TODAY} 21:00`, `${TOMORROW} 09:00`, `${TOMORROW} 14:00`];
    expect(fresh({ everyMin: 10 })).toEqual(later);
    expect(fresh({})).toEqual(later);
    // Its reminder was due at 14:55, but the time itself is still to come.
    const soon = { days: EVERY_DAY, times: ['15:05'] };
    expect(
      fresh({ everyMin: 5, leadMin: 10, [`plan:${TODAY}`]: soon })[0]
    ).toBe(`${TODAY} 15:05`);
  });

  test('R11 no alarm without a time, without a reminder or on a free day', () => {
    const plan = (days: string, times: string[]) => ({
      [`plan:${TODAY}`]: { days, times },
    });
    // 24 December 2026 is a Thursday.
    const sunday = habitAlerts('ws', [habit(plan('0000001', ['09:00']))], NOW);
    expect(sunday.map(a => target(a.id).date)).toEqual(['2026-12-27']);
    expect(habitAlerts('ws', [habit(plan(EVERY_DAY, []))], NOW)).toEqual([]);
    expect(habitAlerts('ws', [habit({ leadMin: null })], NOW)).toEqual([]);
  });

  test('a reminder before the time says how long', () => {
    const [first] = on(TODAY, [habit({ leadMin: 10 })]);
    expect(clock(first.atMs)).toBe('08:50');
    expect(first.body).toBe('Due in 10 min (09:00)');
  });

  test('R12 of too many alarms the soonest stay', () => {
    const many = Array.from({ length: 120 }, (_, i) =>
      habit({ id: `h${i}`, everyMin: 10 })
    );
    saveCopy('ws', many);
    const kept = forHost(allHabitAlerts(null, [], NOW), NOW);
    expect(kept).toHaveLength(200);
    expect(kept.filter(a => target(a.id).time === '09:00')).toHaveLength(120);
  });
});

describe('alarms of all workspaces', () => {
  const workspaces = (known: string[] | null, now = NOW) => [
    ...new Set(
      allHabitAlerts(known, [], now).map(a => target(a.id).workspaceId)
    ),
  ];

  test('R2, R3 closed ones ring too, deleted ones do not', () => {
    saveCopy('home', [habit()]);
    saveCopy('work', [habit({ id: 'w' })]);
    expect(workspaces(null)).toEqual(['home', 'work']);
    expect(workspaces(['home', 'work'])).toEqual(['home', 'work']);
    expect(workspaces(['home'])).toEqual(['home']);
    // Deleting the last habit of the open workspace.
    saveCopy('home', []);
    expect(workspaces(['home', 'work'])).toEqual(['work']);
  });

  test('a copy keeps what the alarms need and no old ticks', () => {
    saveCopy('ws', [
      habit({
        notes: 'private',
        'done:2026-01-01:09:00': true,
        [`done:${TODAY}:09:00`]: true,
      }),
    ]);
    const saved = JSON.stringify(localStorage.getItem('atlas_habit_copies_v1'));
    expect(saved).not.toContain('private');
    expect(saved).not.toContain('2026-01-01');
    expect(target(allHabitAlerts(null, [], NOW)[0].id).time).toBe('21:00');
  });

  test('R6 a press that waits for its workspace already ends the alarm', () => {
    saveCopy('home', [habit()]);
    saveCopy('work', [habit()]);
    const id = `habit/work/h/09:00|${TODAY}|09:00|0`;
    const first = allHabitAlerts(null, [{ id, action: 'done' }], NOW)
      .filter(a => target(a.id).date === TODAY)
      .map(a => a.id.split('|')[0]);
    expect(first).toEqual([
      'habit/home/h/09:00',
      'habit/home/h/21:00',
      'habit/work/h/21:00',
    ]);
    const untilMs = NOW + 5 * 3_600_000;
    const snooze = [{ id, action: 'snooze' as const, untilMs }];
    const now = ms(TODAY, '09:00') + 1;
    const moved = allHabitAlerts(['work'], snooze, now)[0];
    expect(moved.atMs).toBe(untilMs);
  });

  test('R13 09:00 is 09:00 in another time zone, also for a closed workspace', () => {
    process.env.TZ = 'Asia/Kolkata';
    saveCopy('closed', [habit()]);
    const india = allHabitAlerts(null, [], NOW)[0].atMs;
    process.env.TZ = 'Europe/Berlin';
    const berlin = allHabitAlerts(null, [], NOW)[0].atMs;
    expect((berlin - india) / 3_600_000).toBe(4.5);
    expect(clock(berlin)).toBe('09:00');
  });

  test('broken storage gives no alarms and no crash', () => {
    localStorage.setItem('atlas_habit_copies_v1', '{oops');
    expect(allHabitAlerts(null, [], NOW)).toEqual([]);
  });
});

test.each(['2027-03-14', '2027-11-07'])(
  'HA14 one local alarm across clock changes and flights on %s',
  day => {
    const plan = { days: EVERY_DAY, times: ['09:00'] };
    const due = habit({ [`plan:${TODAY}`]: plan });
    const walk = habit({ [`plan:${TODAY}`]: plan, [`done:${day}:09:00`]: true });
    const zones = ['America/New_York', 'Asia/Kolkata', 'America/Los_Angeles'];
    for (const zone of zones) {
      process.env.TZ = zone;
      const now = ms(day, '08:30');
      const alarms = on(day, [due], now);
      expect(alarms).toHaveLength(1);
      expect(clock(alarms[0].atMs)).toBe('09:00');
      expect(on(day, [walk], now)).toEqual([]);
      expect(dayOf(walk, day, day).state).toBe('done');
    }
  }
);
