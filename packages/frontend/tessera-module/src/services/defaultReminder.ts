import type { TesseraItem } from '@tessera/core';

export const DEFAULT_REMINDER_MIN = 10;

/** Local timestamp of a todo's due date + time, or null if either is missing or bad. */
export function dueTimestamp(
  item: Pick<TesseraItem, 'dueDate' | 'dueTime'>
): number | null {
  if (!item.dueDate || !item.dueTime) return null;
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.dueDate);
  const t = /^(\d{2}):(\d{2})$/.exec(item.dueTime);
  if (!d || !t) return null;
  const hh = Number(t[1]);
  const mm = Number(t[2]);
  if (hh > 23 || mm > 59) return null;
  return new Date(
    Number(d[1]),
    Number(d[2]) - 1,
    Number(d[3]),
    hh,
    mm,
    0,
    0
  ).getTime();
}

/**
 * Atlas: a new todo with a future due time gets a reminder automatically.
 * - It is left alone if it already has a reminder (alertBeforeMin set).
 * - `pref` undefined = 10 minutes; 0 or null = automatic reminders off.
 * - If the lead time has already passed, remind at the future due time.
 * - A past or current due time gets no automatic reminder, unless the todo repeats.
 */
export function withDefaultReminder<
  T extends Pick<
    TesseraItem,
    'dueDate' | 'dueTime' | 'alertBeforeMin' | 'repeat'
  >,
>(item: T, now: number, pref: number | null | undefined): T {
  if (item.alertBeforeMin != null) return item;
  const lead = pref === undefined ? DEFAULT_REMINDER_MIN : pref;
  if (!lead || lead < 0) return item;
  const due = dueTimestamp(item);
  if (due === null) return item;
  if (item.repeat) return { ...item, alertBeforeMin: lead };
  const ahead = due - now;
  if (ahead > lead * 60_000) return { ...item, alertBeforeMin: lead };
  if (ahead > 0) return { ...item, alertBeforeMin: 0 };
  return item;
}

/**
 * The lead time can already be over when a todo is saved: its alert then comes at the due time.
 * A repeating todo keeps its lead time for the dates after this one.
 * A carried todo waits for today's alert: yesterday's never rang at the new time.
 */
export function keepFirstAlert(
  item: Pick<
    TesseraItem,
    'dueDate' | 'carriedFromDate' | 'dueTime' | 'alertBeforeMin' | 'repeat'
  >,
  now: number
): Pick<TesseraItem, 'alertBeforeMin' | 'snoozedUntil'> {
  const due = dueTimestamp(item);
  if (item.alertBeforeMin == null || due === null || due <= now) return {};
  const alertAt = due - item.alertBeforeMin * 60_000;
  if (alertAt > now)
    return item.carriedFromDate ? { snoozedUntil: alertAt } : {};
  if (item.repeat) return { snoozedUntil: due };
  return {
    alertBeforeMin: 0,
    ...(item.carriedFromDate ? { snoozedUntil: due } : {}),
  };
}

/** True when saving gave the todo a coming alert that `before` did not have. */
export function hasNewAlert(
  saved: TesseraItem,
  before: TesseraItem | null | undefined,
  now: number
): boolean {
  const due = dueTimestamp(saved);
  if (saved.status === 'done' || saved.alertBeforeMin == null || due === null)
    return false;
  if (due <= now && !saved.repeat) return false;
  return (
    !before ||
    before.dueDate !== saved.dueDate ||
    before.dueTime !== saved.dueTime ||
    before.alertBeforeMin !== saved.alertBeforeMin ||
    Boolean(before.alertEveryMin) !== Boolean(saved.alertEveryMin) ||
    before.repeat !== saved.repeat
  );
}
