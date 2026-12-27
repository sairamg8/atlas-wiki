import {
  onHabitReminders,
  onOtherTabPresses,
  refreshHabitReminders,
  takeHabitPresses,
} from '@tessera/module/services/habitReminders';
import {
  lastRing,
  type NativeTaskReminder,
} from '@tessera/module/services/taskReminders';
import { LiveData } from '@toeverything/infra';

import { saveCopy, targetOf, workspacePrefix } from './alerts';
import type { HabitsService } from './services/habits';

/**
 * While a workspace is open: keeps the copy for its alarms up to date and applies the presses that
 * wait for it. Returns a function that ends this.
 */
export function connectHabitAlarms(
  workspaceId: string,
  service: Pick<HabitsService, 'habits$' | 'isLoading$' | 'tick' | 'snooze'>
): () => void {
  const applyPresses = () => {
    if (service.isLoading$.value) return;
    for (const press of takeHabitPresses(workspacePrefix(workspaceId))) {
      const { habitId, date, time } = targetOf(press.id);
      if (press.action === 'done') service.tick(habitId, date, time, true);
      else if (press.untilMs) service.snooze(habitId, time, press.untilMs);
    }
  };
  const stop = onHabitReminders(applyPresses);
  const stopOtherTabs = onOtherTabPresses(applyPresses);
  const subscription = LiveData.computed(get =>
    get(service.isLoading$) ? null : get(service.habits$)
  ).subscribe(habits => {
    if (!habits) return;
    saveCopy(workspaceId, habits);
    refreshHabitReminders();
  });
  return () => {
    stop();
    stopOtherTabs();
    subscription.unsubscribe();
  };
}

/** Until when the alarms were shown inside the app, by any of its tabs. */
const SHOWN_KEY = 'atlas_habit_alarms_shown_v1';
/** The same for this tab alone, while localStorage is full. */
let shownHere: number | null = null;
const LATE_MIN = 10;

/** The alarms that rang since the last call, without those that are too old to show. */
export function takeNewRings(
  alerts: readonly NativeTaskReminder[],
  now: number
): NativeTaskReminder[] {
  const shown = Number(localStorage.getItem(SHOWN_KEY) ?? shownHere ?? now);
  try {
    localStorage.setItem(SHOWN_KEY, String(now));
    shownHere = null;
  } catch {
    shownHere = now;
  }
  // The clock may have been set back.
  const since = Math.min(shown, now);
  return alerts.filter(alert => {
    const ring = lastRing(alert, now);
    const late = (alert.everyMin ?? LATE_MIN) * 60_000;
    return ring !== null && ring > since && now <= ring + late;
  });
}
