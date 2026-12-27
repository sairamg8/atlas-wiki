import { isValidIsoDate, shiftLocalIsoDate } from './time.ts';
import type { TesseraItem, TodoRepeat } from './types.ts';

/**
 * Repeating todos. A repeating todo is one item: completing it moves it to its next date instead
 * of closing it. The dates are counted from the day the user chose, so a todo that was carried
 * forward from Monday to Wednesday still comes back on Monday.
 *
 * Carrying makes `dueDate` and `carriedFromDate` a span: the todo is open since its chosen date
 * and alerts on every day up to its due date. An alert belongs to the todo as long as its date is
 * not before the chosen date (`chosenDate`). Within the span it belongs to the last date of the
 * series before it (`occurrenceDate`), and completing it from there leaves later dates open.
 */

export const TODO_REPEATS: readonly TodoRepeat[] = [
  'daily',
  'weekdays',
  'weekly',
  'monthly',
];

type RepeatFields = Pick<
  TesseraItem,
  'repeat' | 'repeatDay' | 'dueDate' | 'carriedFromDate'
>;

/** 0 = Sunday. */
function weekday(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).getDay();
}

export function isWeekendIso(iso: string): boolean {
  const day = weekday(iso);
  return day === 0 || day === 6;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function latest(...isoDates: string[]): string {
  return isoDates.reduce((a, b) => (a > b ? a : b));
}

/** The day the user chose; carry-forward moves `dueDate` but keeps this one. */
export function chosenDate(
  item: Pick<TesseraItem, 'dueDate' | 'carriedFromDate'>
): string | null {
  if (isValidIsoDate(item.carriedFromDate)) return item.carriedFromDate;
  return isValidIsoDate(item.dueDate) ? item.dueDate : null;
}

/**
 * Day of the month a monthly todo belongs to. A todo of the 31st sits on 28 February, and
 * `repeatDay` remembers the 31. It counts only while the date still fits it, so choosing another
 * date starts over from that date.
 */
function monthlyDay(item: RepeatFields, chosen: string): number {
  const [y, m, d] = chosen.split('-').map(Number) as [number, number, number];
  const wanted = item.repeatDay;
  return wanted && Math.min(wanted, daysInMonth(y, m)) === d ? wanted : d;
}

/** First date of the series after `afterIso`, or null when the todo does not repeat. */
export function nextRepeatDate(
  item: RepeatFields,
  afterIso: string
): string | null {
  const chosen = chosenDate(item);
  if (!item.repeat || !chosen) return null;
  if (item.repeat === 'monthly') {
    const day = monthlyDay(item, chosen);
    let [y, m] = afterIso.split('-').map(Number) as [number, number];
    for (;;) {
      const d = Math.min(day, daysInMonth(y, m));
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (iso > afterIso) return iso;
      m += 1;
      if (m > 12) [y, m] = [y + 1, 1];
    }
  }
  let next = shiftLocalIsoDate(afterIso, 1);
  while (
    (item.repeat === 'weekdays' && isWeekendIso(next)) ||
    (item.repeat === 'weekly' && weekday(next) !== weekday(chosen))
  ) {
    next = shiftLocalIsoDate(next, 1);
  }
  return next;
}

/** True when `iso` is a date of the series of `item` after its chosen one. */
export function isLaterRepeatDate(item: RepeatFields, iso: string): boolean {
  const chosen = chosenDate(item);
  if (!chosen || iso <= chosen) return false;
  return nextRepeatDate(item, shiftLocalIsoDate(iso, -1)) === iso;
}

/** The date that an alert of `iso` is about: `iso` can be a day the todo was carried to. */
export function occurrenceDate(item: RepeatFields, iso: string): string {
  const chosen = chosenDate(item);
  if (!chosen || iso <= chosen) return iso;
  if (!item.repeat) return chosen;
  let day = iso;
  while (day > chosen && !isLaterRepeatDate(item, day))
    day = shiftLocalIsoDate(day, -1);
  return day;
}

/**
 * What completing a repeating todo changes: it opens again on its next date, with its subtasks
 * unticked. Null when the todo does not repeat, so it is simply done.
 *
 * `alertDate` is set when it was completed from the alert of that date. That can be an old alert,
 * so only the dates up to it are done. The one after it is carried to today when it is past.
 */
export function completeRepeating(
  item: TesseraItem,
  todayIso: string,
  alertDate?: string
): Partial<TesseraItem> | null {
  const chosen = chosenDate(item);
  if (!chosen || !item.dueDate) return null;
  // Done early: skip the date it was done for, not only today.
  const next = nextRepeatDate(
    item,
    alertDate ?? latest(item.dueDate, todayIso)
  );
  if (!next) return null;
  return {
    status: 'todo',
    dueDate: latest(next, todayIso),
    carriedFromDate: next < todayIso ? next : null,
    repeatDay: item.repeat === 'monthly' ? monthlyDay(item, chosen) : null,
    ...(item.items
      ? { items: item.items.map(step => ({ ...step, done: false })) }
      : {}),
  };
}
