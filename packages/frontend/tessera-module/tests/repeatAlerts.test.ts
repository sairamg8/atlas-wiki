import test from 'node:test';
import assert from 'node:assert/strict';
import type { TesseraItem, TesseraSnapshot } from '@tessera/core';
import {
  isRinging,
  lastRing,
  snoozeTodo,
  todoAlerts,
  upcomingTaskReminders,
} from '../src/services/taskReminders.ts';
import {
  hasNewAlert,
  keepFirstAlert,
  withDefaultReminder,
} from '../src/services/defaultReminder.ts';
import { repeatLabel } from '../src/services/repeatLabel.ts';

// Friday 15 January 2027. No window here, so lists are built as for Android.
const at = (day: number, h: number, m = 0) =>
  new Date(2027, 0, day, h, m).getTime();
const MIN = 60_000;

function item(over: Partial<TesseraItem> = {}): TesseraItem {
  return {
    id: 'a',
    key: 'TES-1',
    title: 'Take medicine',
    status: 'todo',
    dueDate: '2027-01-15',
    dueTime: '09:00',
    alertBeforeMin: 0,
    ...over,
  } as TesseraItem;
}
const days = (list: { atMs: number }[]) =>
  list.map(r => new Date(r.atMs).getDate());

test('the host gets the next alert of a repeating todo and the days it comes again', () => {
  const next = (over: Partial<TesseraItem>) =>
    upcomingTaskReminders([item(over)], at(15, 8)).map(r => [
      new Date(r.atMs).getDate(),
      r.days,
    ]);
  assert.deepEqual(next({ repeat: 'daily' }), [[15, '1111111']]);
  assert.deepEqual(next({ repeat: 'weekdays' }), [[15, '1111100']]);
  assert.deepEqual(next({ repeat: 'weekly' }), [[15, '0000100']]);
  // Carried from Wednesday: it still comes back on Wednesdays.
  assert.deepEqual(
    next({ repeat: 'weekly', carriedFromDate: '2027-01-13' }).at(-1),
    [15, '0010000']
  );
  assert.deepEqual(next({}), [[15, undefined]]);
});

test('a monthly todo is handed over for the next 30 months', () => {
  const list = upcomingTaskReminders([item({ repeat: 'monthly' })], at(15, 8));
  assert.equal(list.length, 31);
  assert.ok(list.every(r => new Date(r.atMs).getDate() === 15 && !r.days));
});

test('many daily todos leave room for one that is due in two months', () => {
  const daily = Array.from({ length: 10 }, (_, i) =>
    item({ id: `d${i}`, repeat: 'daily' })
  );
  const list = upcomingTaskReminders(
    [...daily, item({ id: 'dentist', dueDate: '2027-03-15' })],
    at(15, 8)
  );
  assert.equal(list.at(-1)!.id, 'dentist|2027-03-15|09:00|0');
});

test("today's alert is over: the next dates still alert", () => {
  const list = upcomingTaskReminders(
    [item({ repeat: 'weekdays' })],
    at(15, 9, 1)
  );
  assert.deepEqual(days(list), [18]);
});

test('a repeating todo left alone for months still alerts from today on', () => {
  const old = item({ repeat: 'daily', dueDate: '2026-09-01' });
  assert.deepEqual(days(upcomingTaskReminders([old], at(15, 8))), [15]);
  assert.deepEqual(days(upcomingTaskReminders([old], at(15, 9, 1))), [16]);
});

test('completing it removes the alerts of that date only', () => {
  const done = item({ repeat: 'daily', dueDate: '2027-01-16' });
  assert.deepEqual(days(upcomingTaskReminders([done], at(15, 8))), [16]);
  assert.deepEqual(
    upcomingTaskReminders([item({ status: 'done' })], at(15, 8)),
    []
  );
});

test('ring until done: stays in the list while it rings', () => {
  const todo = item({ alertEveryMin: 5 });
  const [r] = upcomingTaskReminders([todo], at(15, 9, 12));
  assert.equal(r!.atMs, at(15, 9));
  assert.equal(r!.everyMin, 5);
  assert.equal(r!.body, 'Due at 09:00');
  assert.equal(lastRing(r!, at(15, 9, 12)), at(15, 9, 10));
  assert.equal(lastRing(r!, at(15, 8, 59)), null);
  assert.equal(isRinging(todo, at(15, 8, 59)), false);
  assert.equal(isRinging(todo, at(15, 9)), true);
  assert.equal(isRinging(item(), at(15, 9)), false);
  assert.deepEqual(
    upcomingTaskReminders([{ ...todo, status: 'done' }], at(15, 9, 12)),
    []
  );
});

test('it stops where the alert of the next date takes over', () => {
  const todo = item({ alertEveryMin: 5, repeat: 'daily' });
  const [first, second] = upcomingTaskReminders([todo], at(15, 9, 12));
  assert.equal(first!.untilMs, second!.atMs);
  const rings = todoAlerts([todo], at(16, 9, 3)).filter(
    a => a.atMs <= at(16, 9, 3)
  );
  assert.deepEqual(days(rings), [16]);
});

test('still ringing when the todo is carried to the next day at midnight', () => {
  const before = item({ alertEveryMin: 10, dueTime: '23:50' });
  const after = item({
    alertEveryMin: 10,
    dueTime: '23:50',
    dueDate: '2027-01-16',
    carriedFromDate: '2027-01-15',
  });
  const id = upcomingTaskReminders([before], at(15, 23, 55))[0]!.id;
  assert.equal(upcomingTaskReminders([after], at(16, 0, 5))[0]!.id, id);
  assert.equal(isRinging(after, at(16, 0, 5)), true);
});

test('snooze keeps quiet for 10 minutes, then the rhythm goes on', () => {
  const now = at(15, 9, 12);
  const snapshot = {
    items: [item({ alertEveryMin: 5 }), item({ id: 'b' })],
  } as TesseraSnapshot;
  const [snoozed, other] = snoozeTodo(snapshot, 'a', now).items;
  assert.equal(other!.snoozedUntil, undefined);
  const [r] = upcomingTaskReminders([snoozed!], now);
  assert.equal(r!.atMs, at(15, 9, 22));
  assert.equal(isRinging(snoozed!, at(15, 9, 21)), false);
  assert.equal(lastRing(r!, at(15, 9, 28)), at(15, 9, 27));
});

test('a snoozed single alert rings once more; the coming dates are not moved', () => {
  const todo = item({ repeat: 'daily', snoozedUntil: at(15, 9, 10) });
  const list = upcomingTaskReminders([todo], at(15, 9, 1));
  assert.equal(list[0]!.atMs, at(15, 9, 10));
  assert.equal(list[1]!.atMs, at(16, 9));
  const later = upcomingTaskReminders([todo], at(15, 9, 11));
  assert.equal(later[0]!.atMs, at(16, 9));
});

test('ids change with the ring setting, so the phone arms it again', () => {
  const id = (over: Partial<TesseraItem>) =>
    upcomingTaskReminders([item(over)], at(15, 8))[0]!.id;
  assert.notEqual(id({}), id({ alertEveryMin: 5 }));
  assert.notEqual(id({ alertEveryMin: 10 }), id({ alertEveryMin: 5 }));
});

test('saved after the lead time: a single todo alerts at its time', () => {
  const todo = item({ alertBeforeMin: 10 });
  assert.deepEqual(keepFirstAlert(todo, at(15, 8, 55)), { alertBeforeMin: 0 });
  assert.deepEqual(keepFirstAlert(todo, at(15, 8, 40)), {});
  assert.deepEqual(keepFirstAlert(todo, at(15, 9, 5)), {});
});

test('saved after the lead time: a repeating todo keeps it for the next dates', () => {
  const todo = item({ alertBeforeMin: 10, repeat: 'daily' });
  const now = at(15, 8, 55);
  const saved = { ...todo, ...keepFirstAlert(todo, now) };
  const list = upcomingTaskReminders([saved], now);
  assert.equal(list[0]!.atMs, at(15, 9));
  assert.equal(list[1]!.atMs, at(16, 8, 50));
});

test('a new time on a carried todo waits for today', () => {
  const before = item({ carriedFromDate: '2027-01-14', alertEveryMin: 5 });
  const now = at(15, 8);
  assert.equal(isRinging({ ...before, dueTime: '18:00' }, now), true);
  for (const over of [{}, { repeat: 'daily' }, { alertBeforeMin: 720 }]) {
    const saved = { ...before, dueTime: '18:00', ...over } as TesseraItem;
    assert.equal(hasNewAlert(saved, before, now), true);
    const quiet = { ...saved, ...keepFirstAlert(saved, now) };
    assert.equal(isRinging(quiet, now), false);
    assert.equal(isRinging(quiet, at(15, 17, 59)), false);
    assert.equal(isRinging(quiet, at(15, 18)), true);
  }
  const once = { ...before, alertEveryMin: null };
  assert.equal(hasNewAlert(before, once, now), true);
});

test('a repeating todo gets the default reminder even when today is over', () => {
  const todo = { ...item(), alertBeforeMin: undefined };
  assert.equal(
    withDefaultReminder(todo, at(15, 10), 10).alertBeforeMin,
    undefined
  );
  assert.equal(
    withDefaultReminder({ ...todo, repeat: 'daily' as const }, at(15, 10), 10)
      .alertBeforeMin,
    10
  );
});

test('a new alert is one that is still to come', () => {
  const now = at(15, 8);
  assert.equal(hasNewAlert(item(), null, now), true);
  assert.equal(hasNewAlert(item(), item(), now), false);
  assert.equal(hasNewAlert(item(), item({ dueTime: '10:00' }), now), true);
  assert.equal(hasNewAlert(item(), null, now + 90 * MIN), false);
  assert.equal(
    hasNewAlert(item({ repeat: 'daily' }), item(), now + 90 * MIN),
    true
  );
});

test('repeat labels name the day', () => {
  assert.equal(repeatLabel('daily', '2027-01-15'), 'Every day');
  assert.equal(repeatLabel('monthly', '2027-01-15'), 'Monthly on day 15');
  assert.equal(repeatLabel('weekly', null), 'Every week');
  assert.match(repeatLabel('weekly', '2027-01-15'), /^Every .+/);
});
