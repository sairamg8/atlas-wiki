import type { ActiveFocusState } from './types.ts';
import { shiftLocalIsoDate, toLocalIsoDate } from './time.ts';

/** Display text for dates, timers and ages (re-exported from time.ts). */

/** Formats a dueDate string into a concise display label and visual tone. */
export function formatDueDateLabel(
  dueDate: string | null | undefined,
  nowTsOrOpts: number | { nowTs?: number; completed?: boolean } = Date.now()
): {
  label: string;
  tone: 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'none';
} {
  const nowTs =
    typeof nowTsOrOpts === 'number'
      ? nowTsOrOpts
      : (nowTsOrOpts.nowTs ?? Date.now());
  const completed =
    typeof nowTsOrOpts === 'object' && Boolean(nowTsOrOpts.completed);
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { label: 'No date', tone: 'none' };
  }
  const todayIso = toLocalIsoDate(nowTs);
  if (dueDate === todayIso) return { label: 'Today', tone: 'today' };
  const tomorrowIso = shiftLocalIsoDate(todayIso, 1);
  if (dueDate === tomorrowIso) return { label: 'Tomorrow', tone: 'tomorrow' };
  const [y, m, day] = dueDate.split('-').map(Number);
  const shortDate = new Date(y!, m! - 1, day!).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  if (dueDate < todayIso && !completed)
    return { label: `Overdue · ${shortDate}`, tone: 'overdue' };
  return { label: shortDate, tone: 'upcoming' };
}

export function formatClock(seconds: number): string {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hrs = Math.floor(s / 3600);
  const mins = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const rem = String(s % 60).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mins}:${rem}` : `${mins}:${rem}`;
}

export function formatFocusDisplay(
  state: Pick<ActiveFocusState, 'isOvertime' | 'overtimeSec' | 'remainingSec'>
): string {
  return state.isOvertime
    ? `+${formatClock(state.overtimeSec)} OT`
    : formatClock(state.remainingSec);
}

export function formatTimeAgo(ts: number, nowTs: number = Date.now()): string {
  if (!Number.isFinite(ts) || !Number.isFinite(nowTs)) return 'just now';
  const diffMs = nowTs - ts;
  if (diffMs < 60_000) return 'just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
