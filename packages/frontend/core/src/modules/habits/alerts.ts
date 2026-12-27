import { shiftLocalIsoDate, toLocalIsoDate } from '@tessera/core';
import { HABIT_PREFIX } from '@tessera/module/services/habitReminders';
import type { ReminderAction } from '@tessera/module/services/native/taskReminderBridge';
import {
  type NativeTaskReminder,
  reminderWhenLabel,
} from '@tessera/module/services/taskReminders';

import {
  type Habit,
  isBeforeStart,
  isTime,
  planOn,
  tickKey,
  timesOn,
} from './habit';

const MIN_MS = 60_000;
const DAY_MS = 24 * 60 * MIN_MS;

const at = (date: string, time: string) =>
  new Date(`${date}T${time}`).getTime();

export const workspacePrefix = (workspaceId: string) =>
  `${HABIT_PREFIX}${workspaceId}/`;

/**
 * Alarms of the habits of one workspace, soonest first: those from yesterday on and the next one of
 * each time. The phone and the desktop app make the later ones, see `NativeTaskReminder.days`. An
 * id is "habit/workspace/habit/time|date|time|lead...": Done on the phone also ends older alarms
 * with the same first part, so each time of a habit has its own.
 */
export function habitAlerts(
  workspaceId: string,
  habits: readonly Habit[],
  now: number
): NativeTaskReminder[] {
  return habits
    .flatMap(habit => {
      const lead = habit.leadMin ?? 0;
      // Yesterday, today and a week more: a weekly habit can be ticked already, or have rung the
      // day before.
      const dates = Array.from(
        { length: 9 + Math.ceil((lead * MIN_MS) / DAY_MS) },
        (_, i) => shiftLocalIsoDate(now, i - 1)
      );
      const complete = new Set<string>();
      return dates.flatMap(date =>
        alertsOn(workspaceId, habit, date, now).filter(({ id, days }) => {
          const { time } = targetOf(id);
          if (complete.has(time)) return false;
          if (days && at(date, time) - lead * MIN_MS > now) complete.add(time);
          return true;
        })
      );
    })
    .sort((a, b) => a.atMs - b.atMs);
}

function alertsOn(
  workspaceId: string,
  habit: Habit,
  date: string,
  now: number
): NativeTaskReminder[] {
  const { leadMin, everyMin } = habit;
  if (leadMin === null) return [];
  const times = timesOn(habit, date).filter(
    time => isTime(time) && !isBeforeStart(habit, date, time)
  );
  // A schedule that another one follows does not go on.
  const plan = planOn(habit, date);
  const days = plan === habit.plans.at(-1) ? plan?.days : undefined;
  return times.flatMap((time, i) => {
    if (habit.done.has(tickKey(date, time))) return [];
    const due = at(date, time) - leadMin * MIN_MS;
    const until = habit.snoozed.get(time) ?? 0;
    const snoozed = until >= due;
    // "Again until ticked" goes on until the next time of the habit takes over, or the day is over.
    const next = times[i + 1];
    let end = due + DAY_MS;
    if (everyMin) {
      // What was snoozed past midnight still rings once.
      const once =
        snoozed && until < due + DAY_MS ? until + everyMin * MIN_MS : 0;
      end = Math.min(
        Math.max(at(shiftLocalIsoDate(date, 1), '00:00'), once),
        next ? at(date, next) - leadMin * MIN_MS : Infinity
      );
    }
    const atMs = snoozed ? until : due;
    if (atMs >= end || now >= end) return [];
    return {
      id:
        `${workspacePrefix(workspaceId)}${habit.id}/${time}|${date}|${time}|${leadMin}` +
        (everyMin ? `|every${everyMin}` : '') +
        (snoozed ? `|snoozed${atMs}` : ''),
      atMs,
      title: habit.name || 'Habit',
      body:
        everyMin || snoozed
          ? `Due at ${time}`
          : reminderWhenLabel(leadMin, time),
      ...(everyMin ? { everyMin, untilMs: end } : {}),
      ...(days ? { days } : {}),
      since: date,
    };
  });
}

/** Which tick of which habit an alarm asks for. */
export function targetOf(alertId: string) {
  const [series, date] = alertId.split('|');
  const [, workspaceId, habitId, time] = series.split('/');
  return { workspaceId, habitId, date, time };
}

/** The habits as they will be once these presses are applied. */
export function withPresses(
  habits: readonly Habit[],
  presses: readonly ReminderAction[]
): Habit[] {
  return habits.map(habit => {
    const own = presses.filter(p => targetOf(p.id).habitId === habit.id);
    if (!own.length) return habit;
    const done = new Set(habit.done);
    const snoozed = new Map(habit.snoozed);
    for (const press of own) {
      const { date, time } = targetOf(press.id);
      if (press.action === 'done') done.add(tickKey(date, time));
      else snoozed.set(time, press.untilMs ?? 0);
    }
    return { ...habit, done, snoozed };
  });
}

/**
 * A copy of the habits with a reminder of every workspace that was open on this device. Their
 * alarms go on when another workspace is open, and before this one is loaded.
 */
const COPIES_KEY = 'atlas_habit_copies_v1';
type Copy = Omit<Habit, 'done' | 'snoozed'> & {
  done: string[];
  snoozed: [string, number][];
};
/** Those that did not fit into a full localStorage: an old copy rings for what is done. */
let unsaved: Record<string, Copy[]> = {};

function readCopies(): Record<string, Copy[]> {
  try {
    const saved = JSON.parse(localStorage.getItem(COPIES_KEY) ?? '{}');
    return { ...saved, ...unsaved };
  } catch {
    return { ...unsaved };
  }
}

export function saveCopy(workspaceId: string, habits: readonly Habit[]) {
  const yesterday = shiftLocalIsoDate(toLocalIsoDate(Date.now()), -1);
  const copies = readCopies();
  copies[workspaceId] = habits
    .filter(habit => habit.leadMin !== null)
    .map(habit => ({
      ...habit,
      notes: '',
      done: [...habit.done].filter(key => key >= yesterday),
      snoozed: [...habit.snoozed],
    }));
  try {
    localStorage.setItem(COPIES_KEY, JSON.stringify(copies));
    unsaved = {};
  } catch {
    unsaved[workspaceId] = copies[workspaceId];
  }
}

/**
 * Alarms of all workspaces that are in `known`; null: the list is not there yet, take all. Presses
 * that wait for their workspace count as done.
 */
export function allHabitAlerts(
  known: readonly string[] | null,
  presses: readonly ReminderAction[],
  now: number
): NativeTaskReminder[] {
  return Object.entries(readCopies())
    .filter(([id]) => known === null || known.includes(id))
    .flatMap(([id, copies]) => {
      const habits = copies.map(copy => ({
        ...copy,
        done: new Set(copy.done),
        snoozed: new Map(copy.snoozed),
      }));
      const own = presses.filter(p => p.id.startsWith(workspacePrefix(id)));
      return habitAlerts(id, withPresses(habits, own), now);
    })
    .sort((a, b) => a.atMs - b.atMs);
}
