import type { TesseraItem } from '@tessera/core';

/**
 * Atlas: the Todos screen groups todos by date (one screen instead of the old
 * Todos / List / Board views).
 *
 * - A todo's date is its `dueDate`, or the local day it was created.
 * - Dates in the current calendar month, and any future date, get one group
 *   per day ("Today", "Tomorrow", "Yesterday", "Fri, 12 Dec").
 * - Dates before the current month are grouped per month ("November 2026"),
 *   and only months that have todos appear.
 * - Order: Today first, then upcoming days (soonest first), then earlier days
 *   of this month (newest first), then months (newest first).
 * - Inside a group: open todos first (by time, then creation), done last.
 */

export type TodoDateGroupKind = 'today' | 'future' | 'day' | 'month';

export interface TodoDateGroup {
  /** Stable id: `d:YYYY-MM-DD` or `m:YYYY-MM`. */
  key: string;
  kind: TodoDateGroupKind;
  label: string;
  items: TesseraItem[];
  openCount: number;
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Local YYYY-MM-DD for a timestamp. */
export function localDayKey(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Shift a YYYY-MM-DD by whole days (calendar-safe, DST-safe). */
export function addDays(iso: string, days: number): string {
  const m = ISO_DAY.exec(iso);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days, 12);
  return localDayKey(d.getTime());
}

function isValidIsoDay(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = ISO_DAY.exec(value);
  if (!m) return false;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  // Day must exist in that month (rejects 2026-02-30).
  return day <= new Date(Number(m[1]), month, 0).getDate();
}

/** The date a todo is filed under. */
export function todoDayKey(
  item: Pick<TesseraItem, 'dueDate' | 'createdAt'>
): string {
  if (isValidIsoDay(item.dueDate)) return item.dueDate;
  const ts = Number.isFinite(item.createdAt) ? item.createdAt : Date.now();
  return localDayKey(ts);
}

function dayLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'Today';
  if (iso === addDays(todayIso, 1)) return 'Tomorrow';
  if (iso === addDays(todayIso, -1)) return 'Yesterday';
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const sameYear = iso.slice(0, 4) === todayIso.slice(0, 4);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

function monthLabel(ym: string): string {
  const [y = 1970, m = 1] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function timeRank(item: TesseraItem): string {
  return typeof item.dueTime === 'string' && /^\d{2}:\d{2}$/.test(item.dueTime)
    ? item.dueTime
    : '99:99';
}

function compareInGroup(a: TesseraItem, b: TesseraItem): number {
  const aDone = a.status === 'done' ? 1 : 0;
  const bDone = b.status === 'done' ? 1 : 0;
  if (aDone !== bDone) return aDone - bDone;
  const t = timeRank(a).localeCompare(timeRank(b));
  if (t !== 0) return t;
  return (a.createdAt ?? 0) - (b.createdAt ?? 0);
}

export function groupTodosByDate(
  items: readonly TesseraItem[],
  todayIso: string
): TodoDateGroup[] {
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const buckets = new Map<
    string,
    { kind: TodoDateGroupKind; sortKey: string; items: TesseraItem[] }
  >();

  for (const item of items) {
    if (item.deletedAt) continue;
    const day = todoDayKey(item);
    let key: string;
    let kind: TodoDateGroupKind;
    let sortKey: string;
    if (day === todayIso) {
      key = `d:${day}`;
      kind = 'today';
      sortKey = day;
    } else if (day > todayIso) {
      key = `d:${day}`;
      kind = 'future';
      sortKey = day;
    } else if (day >= monthStart) {
      key = `d:${day}`;
      kind = 'day';
      sortKey = day;
    } else {
      const ym = day.slice(0, 7);
      key = `m:${ym}`;
      kind = 'month';
      sortKey = ym;
    }
    const bucket = buckets.get(key) ?? { kind, sortKey, items: [] };
    bucket.items.push(item);
    buckets.set(key, bucket);
  }

  // Today is always present, so the quick-add row has somewhere to land.
  const todayKey = `d:${todayIso}`;
  if (!buckets.has(todayKey))
    buckets.set(todayKey, { kind: 'today', sortKey: todayIso, items: [] });

  const rank: Record<TodoDateGroupKind, number> = {
    today: 0,
    future: 1,
    day: 2,
    month: 3,
  };
  return [...buckets.entries()]
    .sort(([, a], [, b]) => {
      if (a.kind !== b.kind) return rank[a.kind] - rank[b.kind];
      // Upcoming: soonest first. Past days and months: newest first.
      return a.kind === 'future'
        ? a.sortKey.localeCompare(b.sortKey)
        : b.sortKey.localeCompare(a.sortKey);
    })
    .map(([key, bucket]) => {
      const sorted = [...bucket.items].sort(compareInGroup);
      return {
        key,
        kind: bucket.kind,
        label:
          bucket.kind === 'month'
            ? monthLabel(bucket.sortKey)
            : dayLabel(bucket.sortKey, todayIso),
        items: sorted,
        openCount: sorted.filter(it => it.status !== 'done').length,
      };
    });
}
