import { isValidIsoDate, shiftLocalIsoDate } from '@tessera/core';

/** The tick of a habit without times. */
export const ANY_TIME = 'any';

/** The schedule from one date on, until the next plan starts. */
export interface HabitPlan {
  from: string;
  /** Seven times 0 or 1, Monday first. */
  days: string;
  /** "HH:mm", sorted, each once. Empty: one tick a day at any time. */
  times: string[];
  /**
   * Those of `times` that were over already on the first day, when they were chosen. Not set in
   * habits from before version 1.1.0: there `createdAt` says it for the day the habit was made.
   */
  over?: string[];
  /**
   * What a moved time was called before. A device that did not know of the move yet can still tick
   * the old time.
   */
  was?: Record<string, string[]>;
}

export interface Habit {
  id: string;
  name: string;
  notes: string;
  createdAt: number;
  /** Minutes before each time; null: no reminder. */
  leadMin: number | null;
  /** Ring again every so many minutes until ticked; null: ring once. */
  everyMin: number | null;
  /** Oldest first. */
  plans: HabitPlan[];
  /** `tickKey` of everything that is ticked. */
  done: ReadonlySet<string>;
  /** Time to the moment until which it is quiet. */
  snoozed: ReadonlyMap<string, number>;
}

/** What the form edits. */
export interface HabitDraft {
  name: string;
  notes: string;
  days: string;
  /** `was` is the time this row had before the edit. */
  times: { time: string; was?: string }[];
  leadMin: number | null;
  everyMin: number | null;
}

export const EVERY_DAY = '1111111';
export const EVERY_WEEKDAY = '1111100';

export const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const isDays = (value: unknown): value is string =>
  typeof value === 'string' && /^(?=.*1)[01]{7}$/.test(value);

export const tickKey = (date: string, time: string) => `${date}:${time}`;
export const sortedTimes = (times: string[]) => [...new Set(times)].sort();

const minutes = (value: unknown, least: number) =>
  typeof value === 'number' && value >= least ? value : null;

/**
 * "plan:date" is a whole schedule. What was changed is in "days:date" or "times:date" as well, so
 * that the days from one device and the times from another both stay. What was not changed goes on
 * from the plan `before`: another device can have changed it there in the meantime.
 */
function readPlan(
  row: Record<string, unknown>,
  from: string,
  before?: HabitPlan
) {
  const whole = row[`plan:${from}`] as Partial<HabitPlan> | null;
  const own = row[`times:${from}`] as Partial<HabitPlan> | null | undefined;
  const ownDays = row[`days:${from}`];
  if (!isValidIsoDate(from) || !isDays(whole?.days)) return null;
  const newTimes = Array.isArray(own?.times) ? own : null;
  const newDays = isDays(ownDays) ? ownDays : null;
  const same = newTimes || newDays ? (before ?? whole) : whole;
  const { times, was } = newTimes ?? same;
  const plan: HabitPlan = {
    from,
    days: newDays ?? same.days ?? whole.days,
    times: sortedTimes(Array.isArray(times) ? times.filter(isTime) : []),
  };
  const over = [whole.over, own?.over].filter(Array.isArray);
  if (over.length) plan.over = sortedTimes(over.flat().filter(isTime));
  if (was)
    plan.was = Object.fromEntries(
      Object.entries(was).filter(([, names]) => Array.isArray(names))
    );
  return plan;
}

/** The new name of a time that this plan moved. */
const movedTo = (plan: HabitPlan | undefined, time: string) =>
  plan?.was && !plan.times.includes(time)
    ? plan.times.find(t => plan.was?.[t]?.includes(time))
    : undefined;

/**
 * A row of the `habits` table. Each schedule and each tick is a field of its own, so changes from
 * two devices do not overwrite each other. Fields that make no sense are left out.
 */
export function readHabit(row: { id: string; [field: string]: unknown }) {
  const starts: string[] = [];
  const done = new Set<string>();
  const snoozed = new Map<string, number>();
  for (const [field, value] of Object.entries(row)) {
    const colon = field.indexOf(':');
    const rest = field.slice(colon + 1);
    switch (field.slice(0, Math.max(colon, 0))) {
      case 'done':
        if (value === true) done.add(rest);
        break;
      case 'snooze':
        if (typeof value === 'number') snoozed.set(rest, value);
        break;
      case 'plan':
        starts.push(rest);
    }
  }
  const plans: HabitPlan[] = [];
  for (const from of starts.sort()) {
    const plan = readPlan(row, from, plans.at(-1));
    if (plan) plans.push(plan);
  }
  for (const key of done) {
    const [date, time] = [key.slice(0, 10), key.slice(11)];
    const moved = movedTo(
      plans.findLast(p => p.from <= date),
      time
    );
    // Its own tick, or its removal, says more.
    if (moved && row[`done:${tickKey(date, moved)}`] === undefined)
      done.add(tickKey(date, moved));
  }
  for (const [time, until] of snoozed) {
    const moved = movedTo(plans.at(-1), time);
    if (moved && !snoozed.has(moved)) snoozed.set(moved, until);
  }
  return {
    id: row.id,
    name: typeof row.name === 'string' ? row.name : '',
    notes: typeof row.notes === 'string' ? row.notes : '',
    createdAt: typeof row.createdAt === 'number' ? row.createdAt : 0,
    leadMin: minutes(row.leadMin, 0),
    everyMin: minutes(row.everyMin, 1),
    plans,
    done,
    snoozed,
  } satisfies Habit;
}

export function planOn(habit: Habit, date: string): HabitPlan | undefined {
  return habit.plans.findLast(plan => plan.from <= date);
}

/** 0 = Monday. */
export const weekdayOf = (date: string) => (new Date(date).getUTCDay() + 6) % 7;

/** A date without a time is read as UTC, where every day has 24 hours. */
export const nextDate = (date: string, days = 1) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** The times to tick on this date, empty when the habit is not for this day. */
export function timesOn(habit: Habit, date: string): string[] {
  const plan = planOn(habit, date);
  if (plan?.days[weekdayOf(date)] !== '1') return [];
  return plan.times.length ? plan.times : [ANY_TIME];
}

const isOver = (date: string, time: string, now: number) =>
  time !== ANY_TIME && new Date(`${date}T${time}`).getTime() < now;

/** True for a time that was over already when the habit was made, or got this time. */
export function isBeforeStart(habit: Habit, date: string, time: string) {
  const plan = planOn(habit, date);
  if (plan?.from === date && plan.over?.includes(time)) return true;
  // The moment is another time of the day in another time zone.
  return !habit.plans[0]?.over && isOver(date, time, habit.createdAt);
}

/** Which of these times are over already today. */
export const timesOver = (times: string[], today: string) =>
  times.filter(time => isOver(today, time, Date.now()));

/** Which of these times start today and are over already. */
export function newTimesOver(habit: Habit, times: string[], today: string) {
  const old = timesOn(habit, today);
  return timesOver(times, today).filter(
    time => !old.includes(time) || isBeforeStart(habit, today, time)
  );
}

/** Monday to Sunday of the week with this date. */
export function weekOf(date: string): string[] {
  const monday = shiftLocalIsoDate(date, -weekdayOf(date));
  return Array.from({ length: 7 }, (_, i) => shiftLocalIsoDate(monday, i));
}

export type PartOfDay = 'Morning' | 'Afternoon' | 'Evening' | 'Any time';
export const PARTS_OF_DAY: PartOfDay[] = [
  'Morning',
  'Afternoon',
  'Evening',
  'Any time',
];

export function partOfDay(time: string): PartOfDay {
  if (time === ANY_TIME) return 'Any time';
  return time < '12:00' ? 'Morning' : time < '17:00' ? 'Afternoon' : 'Evening';
}

const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/** "Every day", "Every weekday", "Every Sunday", "Mon, Wed, Fri". */
export function daysLabel(days: string): string {
  if (days === EVERY_DAY) return 'Every day';
  if (days === EVERY_WEEKDAY) return 'Every weekday';
  const names = DAY_NAMES.filter((_, i) => days[i] === '1');
  if (names.length === 1) return `Every ${names[0]}`;
  return names.map(name => name.slice(0, 3)).join(', ');
}
