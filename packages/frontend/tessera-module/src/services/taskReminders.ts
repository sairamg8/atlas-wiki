import {
  chosenDate,
  nextRepeatDate,
  occurrenceDate,
  shiftLocalIsoDate,
  toLocalIsoDate,
  type TesseraItem,
  type TesseraSnapshot,
  type TonePreset,
} from '@tessera/core';

import { dueTimestamp } from './defaultReminder.ts';
import { hasDesktopAlarmBridge } from './native/desktopAlarmBridge.ts';
import { getTauriAndroidRaw } from './native/tauriAndroidAdapter.ts';

/** One OS-level reminder, as handed to the Electron main process or Android AlarmManager. */
export interface NativeTaskReminder {
  /** Changes whenever the todo's due date, time or alert changes, so a moved todo re-arms. */
  id: string;
  atMs: number;
  title: string;
  body: string;
  /** Ring again every so many minutes, counted from `atMs`, until the todo leaves the list... */
  everyMin?: number;
  /** ...or until this moment. Set together with `everyMin`. */
  untilMs?: number;
  /**
   * Seven times 0 or 1, Monday first: it comes again on the next of these days. The list has only
   * the next one, and the host makes those after it, so they ring when Atlas is never opened.
   */
  days?: string;
  /** Done on an alert of this date or a later one also ends this reminder (Android). */
  since: string;
  /** The tone picked in the settings (Android). */
  tone?: TonePreset;
}

/** A reminder with the todo it belongs to. */
export interface TodoAlert extends NativeTaskReminder {
  item: TesseraItem;
}

export const SNOOZE_MIN = 10;

/** Of the todos, and as many again of the habits. Android allows 500 alarms for one app. */
const MAX_NATIVE_REMINDERS = 200;
/** The OS holds this many dates of a monthly todo. Those of other repeating todos never end. */
const REPEATS_AHEAD = 30;
const MIN_MS = 60_000;
const DAY_MS = 24 * 60 * MIN_MS;

/** "Due now" or "Due in 10 min (14:30)", shared by the in-app toast and the OS notification. */
export function reminderWhenLabel(
  alertBeforeMin: number,
  dueTime: string
): string {
  return alertBeforeMin === 0
    ? 'Due now'
    : `Due in ${alertBeforeMin} min (${dueTime})`;
}

/** Days of the week a todo repeats on, see `NativeTaskReminder.days`. */
function weekdaysOf(item: TesseraItem): string | undefined {
  if (item.repeat === 'daily') return '1111111';
  if (item.repeat === 'weekdays') return '1111100';
  if (item.repeat !== 'weekly') return undefined;
  const day = (new Date(chosenDate(item)!).getUTCDay() + 6) % 7;
  return [0, 1, 2, 3, 4, 5, 6].map(i => (i === day ? 1 : 0)).join('');
}

/** The dates a todo alerts on, oldest first. Dates whose alert is over a day old are left out. */
function alertDates(item: TesseraItem, now: number): string[] {
  const oldest = toLocalIsoDate(now - DAY_MS);
  const dates = [item.dueDate!];
  // Carried to today at midnight: yesterday's alert can still ring or be snoozed.
  const yesterday = shiftLocalIsoDate(item.dueDate!, -1);
  if (yesterday >= chosenDate(item)!) dates.unshift(yesterday);
  if (item.repeat) {
    let date: string | null = item.dueDate!;
    if (date < oldest) date = shiftLocalIsoDate(oldest, -1);
    for (let i = 0; i < REPEATS_AHEAD; i++) {
      date = nextRepeatDate(item, date);
      if (!date) break;
      dates.push(date);
    }
  }
  return dates.filter(date => date >= oldest);
}

/**
 * Alerts of one todo, from those of the last day to the coming ones. A todo has alerts when it is
 * open and has a due date + time and `alertBeforeMin` (0 = at the due time).
 */
function alertsOf(item: TesseraItem, now: number): TodoAlert[] {
  if (item.deletedAt || item.status === 'done') return [];
  const { dueTime, alertBeforeMin: lead, alertEveryMin, snoozedUntil } = item;
  if (lead == null || !dueTime || dueTimestamp(item) === null) return [];
  const times = alertDates(item, now).map(date => ({
    date,
    at: dueTimestamp({ dueDate: date, dueTime })! - lead * MIN_MS,
  }));
  const days = weekdaysOf(item);
  const next = times.findIndex(({ at }) => at > now);
  const out: TodoAlert[] = [];
  times.forEach(({ date, at }, i) => {
    if (days && next !== -1 && i > next) return;
    // The alert of the next date takes over from this one.
    const end = Math.min(times[i + 1]?.at ?? Infinity, at + DAY_MS);
    const snoozed = snoozedUntil != null && snoozedUntil >= at;
    const atMs = snoozed ? Math.max(at, Math.min(snoozedUntil, end)) : at;
    if (atMs >= end || now >= end) return;
    out.push({
      item,
      id:
        `${item.id}|${date}|${dueTime}|${lead}` +
        (alertEveryMin ? `|every${alertEveryMin}` : '') +
        (snoozed ? `|snoozed${atMs}` : ''),
      atMs,
      title: item.title?.trim() || 'Todo reminder',
      body:
        alertEveryMin || snoozed
          ? `Due at ${dueTime}`
          : reminderWhenLabel(lead, dueTime),
      ...(alertEveryMin ? { everyMin: alertEveryMin, untilMs: end } : {}),
      ...(days ? { days } : {}),
      since: occurrenceDate(item, date),
    });
  });
  return out;
}

/** Alerts of every open todo, soonest first. */
export function todoAlerts(
  items: readonly TesseraItem[],
  now: number
): TodoAlert[] {
  return items
    .flatMap(item => alertsOf(item, now))
    .sort((a, b) => a.atMs - b.atMs);
}

/** When this alert last rang, or null when its time has not come. */
export function lastRing(alert: NativeTaskReminder, now: number) {
  if (now < alert.atMs) return null;
  if (!alert.everyMin) return alert.atMs;
  const every = alert.everyMin * MIN_MS;
  return alert.atMs + Math.floor((now - alert.atMs) / every) * every;
}

/** True while the alert of this todo keeps ringing until it is done or snoozed. */
export function isRinging(item: TesseraItem, now: number): boolean {
  return alertsOf(item, now).some(a => a.everyMin && a.atMs <= now);
}

/**
 * Atlas: the reminders the host has to show, soonest first. Done, deleted and past ones are left
 * out, except one that is still ringing.
 *
 * The desktop app and the phone also get those of the last day. They remember which ones they
 * showed, and need to know whether the todo of a missed one is still open.
 */
export function upcomingTaskReminders(
  items: readonly TesseraItem[],
  now: number
): NativeTaskReminder[] {
  return forHost(todoAlerts(items, now), now).map(
    ({ item: _item, ...reminder }) => reminder
  );
}

/** The part of `alerts`, soonest first, that the host has to show. Habits use it too. */
export function forHost<T extends NativeTaskReminder>(
  alerts: T[],
  now: number
): T[] {
  const host =
    hasDesktopAlarmBridge() || getTauriAndroidRaw()?.syncTaskReminders;
  return alerts
    .filter(a => host || a.everyMin || a.atMs > now)
    .slice(0, MAX_NATIVE_REMINDERS);
}

/** Quiet this todo's alert for a while, on every device. */
export function snoozeTodo(
  snapshot: TesseraSnapshot,
  id: string,
  now: number
): TesseraSnapshot {
  const snoozedUntil = now + SNOOZE_MIN * MIN_MS;
  return {
    ...snapshot,
    updatedAt: now,
    items: snapshot.items.map(it =>
      it.id === id ? { ...it, snoozedUntil, updatedAt: now } : it
    ),
  };
}
