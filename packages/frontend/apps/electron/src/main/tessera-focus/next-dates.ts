import { MISSED_LIMIT_MS, type TaskReminder } from './task-reminder';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * The next date of a reminder is at most a week and an early tick after the last one. One further
 * off was made while the clock of the computer was wrong, unless the reminder starts there.
 */
const MAX_AHEAD_MS = 15 * DAY_MS;

/** An id is "todo|date|time|lead...". */
const seriesOf = (r: TaskReminder) => r.id.split('|')[0];
const dateOf = (r: TaskReminder) => r.id.split('|')[1];

/** The same reminder on another date, at the same local time. */
function onDate(r: TaskReminder, day: Date): TaskReminder {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  const [series, oldDate, time, lead, ...rest] = r.id.split('|');
  const atMs = new Date(`${date}T${time}`).getTime() - Number(lead) * 60_000;
  // A date without a time is read as UTC, where every day has 24 hours.
  const days = (Date.parse(date) - Date.parse(oldDate)) / DAY_MS;
  const until = new Date(r.untilMs);
  until.setDate(until.getDate() + days);
  const flags = rest.filter(part => !part.startsWith('snoozed'));
  return {
    ...r,
    id: [series, date, time, lead, ...flags].join('|'),
    atMs,
    untilMs: r.everyMin ? until.getTime() : 0,
    nextMs: atMs,
  };
}

/** The next dates of a series, and one that passed while the computer was off. */
function datesAfter(last: TaskReminder, now: number): TaskReminder[] {
  const dates: TaskReminder[] = [];
  const oldest = now - MISSED_LIMIT_MS;
  for (const day = new Date(oldest); ; day.setDate(day.getDate() + 1)) {
    if (last.days[(day.getDay() + 6) % 7] !== '1') continue;
    const r = onDate(last, day);
    if (Number.isNaN(r.atMs)) return dates;
    if (r.atMs > now) return [...dates, r];
    // What is more than a day late is not shown any more.
    if (r.atMs > oldest && r.atMs > last.atMs) dates.push(r);
  }
}

/**
 * The list with the next date of every reminder that repeats and has no coming one, or null when
 * nothing is missing.
 */
export function withNextDates(
  list: TaskReminder[],
  now: number
): TaskReminder[] | null {
  const all = new Map<string, TaskReminder[]>();
  for (const r of list)
    all.set(seriesOf(r), [...(all.get(seriesOf(r)) ?? []), r]);

  let changed = false;
  const next = [...all.values()].flatMap(own => {
    own.sort((a, b) => (dateOf(a) < dateOf(b) ? -1 : 1));
    const isComing = (r: TaskReminder, i: number) =>
      r.atMs > now && (i === 0 || r.atMs <= now + MAX_AHEAD_MS);
    const last = own.findLast(r => r.days && r.atMs <= now);
    if (!last || own.some(isComing)) return own;
    changed = true;
    const recent = (r: TaskReminder) =>
      r.atMs > now - MISSED_LIMIT_MS && r.atMs <= now;
    return [
      ...own.filter(r => r === last || recent(r)),
      ...datesAfter(last, now),
    ];
  });
  return changed ? next : null;
}
