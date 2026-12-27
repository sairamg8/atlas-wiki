import { useEffect, useRef, type MutableRefObject } from 'react';
import {
  toLocalIsoDate,
  type AppPreferences,
  type TesseraItem,
  type TesseraSnapshot,
} from '@tessera/core';
import type { ShowToastOptions } from './useAppState';

const PRIORITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

/** Open, not waiting for something, and not planned for a later day. */
const canStart = (it: TesseraItem, todayIso: string) =>
  !it.deletedAt &&
  !['done', 'blocked', 'on_hold'].includes(it.status) &&
  (!it.dueDate || it.dueDate <= todayIso);

/**
 * The tasks to do after `current`: those of today, or when today has none left the overdue ones
 * and those without a date.
 */
export function upNext(
  items: readonly TesseraItem[],
  currentId: string,
  todayIso: string
): TesseraItem[] {
  const candidates = items.filter(
    it => it.id !== currentId && canStart(it, todayIso)
  );
  const todayCandidates = candidates.filter(it => it.dueDate === todayIso);
  const pool = todayCandidates.length > 0 ? todayCandidates : candidates;
  return [...pool]
    .sort(
      (a, b) =>
        (PRIORITY_RANK[a.priority] ?? 2) - (PRIORITY_RANK[b.priority] ?? 2) ||
        b.updatedAt - a.updatedAt
    )
    .slice(0, 3);
}

/**
 * "Auto-start next task" of the settings. Call the result after Complete with the task to do
 * next and the one that is done: the next one starts after the delay, unless the user cancels it,
 * undoes the completion, or something else runs by then.
 */
export function useAutoStartNext(params: {
  prefs: AppPreferences;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  /** A focus or a break is on. */
  busy: boolean;
  showToast: (message: string, opts?: ShowToastOptions) => void;
  start: (item: TesseraItem) => void;
}) {
  const { prefs, snapshotRef, busy, showToast } = params;
  const startRef = useRef(params.start);
  startRef.current = params.start;
  const timerRef = useRef<number | null>(null);
  const cancel = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  useEffect(() => cancel, []);
  useEffect(() => {
    if (busy) cancel();
  }, [busy]);

  return (next: TesseraItem | undefined, doneId?: string) => {
    cancel();
    if (prefs.autoStartNextTask !== true || !next) return;
    const find = (id?: string) =>
      snapshotRef.current.items.find(it => it.id === id);
    const delaySec = Math.max(3, prefs.autoStartNextDelaySec ?? 10);
    // First "Completed … · Undo" stays on screen, then this message until the start.
    const undoSec = Math.min(4, delaySec - 3);
    const startSec = delaySec - undoSec;
    const doneAt = Date.now();
    const start = () => {
      timerRef.current = null;
      const fresh = find(next.id);
      if (!fresh || !canStart(fresh, toLocalIsoDate(Date.now()))) return;
      startRef.current(fresh);
    };
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      // Undo writes the todo again.
      if ((find(doneId)?.updatedAt ?? 0) > doneAt) return;
      timerRef.current = window.setTimeout(start, startSec * 1000);
      showToast(`Next: "${next.title}" starting in ${startSec}s`, {
        durationMs: startSec * 1000,
        actionLabel: 'Cancel',
        onAction: () => {
          cancel();
          showToast('Auto-start cancelled');
        },
      });
    }, undoSec * 1000);
  };
}
