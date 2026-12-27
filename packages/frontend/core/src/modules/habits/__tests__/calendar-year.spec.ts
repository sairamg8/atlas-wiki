import { expect, test } from 'vitest';

import { ANY_TIME, EVERY_DAY, nextDate, readHabit, tickKey } from '../habit';
import { bestStreak, currentStreak, dayOf, recentShare } from '../stats';

const months = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const dates = months.flatMap((length, month) =>
  Array.from(
    { length },
    (_, day) =>
      `2024-${String(month + 1).padStart(2, '0')}-${String(day + 1).padStart(2, '0')}`
  )
);

function dailyHabit(ticks: string[]) {
  return readHabit({
    id: 'daily',
    name: 'Walk',
    'plan:2024-01-01': { days: EVERY_DAY, times: [] },
    ...Object.fromEntries(
      ticks.map(date => [`done:${tickKey(date, ANY_TIME)}`, true])
    ),
  });
}

test('HA16 a continuous streak crosses leap day and every month end', () => {
  const habit = dailyHabit(dates);
  let count = 0;
  for (const length of months) {
    count += length;
    const last = dates[count - 1];
    const next = dates[count] ?? '2025-01-01';
    expect(nextDate(last)).toBe(next);
    expect(nextDate(next, -1)).toBe(last);
    expect(currentStreak(habit, last)).toBe(count);
    expect(currentStreak(habit, next)).toBe(Math.min(count + 1, 366));
  }
});

test('HA17 full leap year with a missed leap day and Christmas', () => {
  const today = '2024-12-31';
  const habit = dailyHabit(
    dates.filter(date => date !== '2024-02-29' && date !== '2024-12-25')
  );
  const days = dates.map(date => dayOf(habit, date, today));
  expect(days.filter(day => day.state === 'done')).toHaveLength(364);
  expect(days.filter(day => day.state === 'missed')).toHaveLength(2);
  // March 1 through December 24, inclusive.
  expect(bestStreak(habit, today)).toBe(299);
  expect(currentStreak(habit, today)).toBe(6);
  expect(recentShare(habit, today)).toEqual({ done: 29, due: 30 });
});
