import { shiftLocalIsoDate } from '@tessera/core';

import { type Habit, isBeforeStart, nextDate, tickKey, timesOn } from './habit';

export type DayState =
  | 'done'
  /** Some of the times are ticked. */
  | 'part'
  | 'open'
  | 'missed'
  /** Not scheduled. */
  | 'none'
  | 'later';

export interface Tick {
  time: string;
  done: boolean;
}

export interface HabitDay {
  state: DayState;
  /** What counts. */
  times: Tick[];
  /** What can be ticked: also times that were over when the habit was made. */
  all: Tick[];
  done: number;
}

/** Ticks done of the ticks that are due. */
export interface Share {
  done: number;
  due: number;
}

const RATE_DAYS = 30;
/** Older days are not counted, so that a broken date cannot keep the page busy. */
const MAX_DAYS = 3660;

export function dayOf(habit: Habit, date: string, today: string): HabitDay {
  const all = timesOn(habit, date).map(time => ({
    time,
    done: habit.done.has(tickKey(date, time)),
  }));
  // A time that was over when the habit was made can be ticked, but it is never missed.
  const times = all.filter(
    ({ time, done }) =>
      done || date >= today || !isBeforeStart(habit, date, time)
  );
  const done = times.filter(t => t.done).length;
  const state: DayState = !times.length
    ? 'none'
    : done === times.length
      ? 'done'
      : date > today
        ? 'later'
        : done
          ? 'part'
          : date === today
            ? 'open'
            : 'missed';
  return { state, times, all, done };
}

/** Scheduled days in a row with everything ticked. An unfinished today does not end it. */
export function currentStreak(habit: Habit, today: string): number {
  const first = habit.plans[0]?.from;
  let count = 0;
  let date = today;
  for (let i = 0; first && date >= first && i < MAX_DAYS; i++) {
    const { state } = dayOf(habit, date, today);
    if (state === 'done') count++;
    else if (state !== 'none' && date < today) break;
    date = nextDate(date, -1);
  }
  return count;
}

export function bestStreak(habit: Habit, today: string): number {
  let count = 0;
  let best = 0;
  const oldest = shiftLocalIsoDate(today, -MAX_DAYS);
  let date = habit.plans[0]?.from;
  if (date && date < oldest) date = oldest;
  while (date && date <= today) {
    const { state } = dayOf(habit, date, today);
    if (state === 'done') best = Math.max(best, ++count);
    else if (state !== 'none' && date < today) count = 0;
    date = nextDate(date);
  }
  return best;
}

/** The last 30 days with today. Today counts only what is ticked. */
export function recentShare(habit: Habit, today: string): Share {
  const share = { done: 0, due: 0 };
  for (let ago = 0; ago < RATE_DAYS; ago++) {
    const day = dayOf(habit, shiftLocalIsoDate(today, -ago), today);
    share.done += day.done;
    share.due += ago === 0 ? day.done : day.times.length;
  }
  return share;
}

export function dayShare(
  habits: readonly Habit[],
  date: string,
  today: string
): Share {
  const share = { done: 0, due: 0 };
  for (const habit of habits) {
    const day = dayOf(habit, date, today);
    share.done += day.done;
    share.due += day.times.length;
  }
  return share;
}

export const percentOf = ({ done, due }: Share): number | null =>
  due ? Math.round((100 * done) / due) : null;

/** Colour of a day in the heatmap: 0 nothing, 4 everything. */
export function levelOf({ done, due }: Share): 0 | 1 | 2 | 3 | 4 {
  if (!done) return 0;
  const part = done / due;
  return part >= 1 ? 4 : part >= 0.7 ? 3 : part >= 0.4 ? 2 : 1;
}
