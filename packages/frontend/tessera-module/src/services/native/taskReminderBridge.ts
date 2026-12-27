import { addHabitPresses, HABIT_PREFIX } from '../habitReminders.ts';
import type { NativeTaskReminder } from '../taskReminders.ts';
import { syncDesktopTaskReminders } from './desktopAlarmBridge.ts';
import { getTauriAndroidRaw } from './tauriAndroidAdapter.ts';

/**
 * Hands the full reminder list to the host, which fires each one as a system notification at
 * its time even when the Todos screen is closed:
 * - Android: AlarmManager (apps/android .../focus/TaskReminders.kt), survives app close + reboot;
 * - Electron: the main process (apps/electron .../tessera-focus/reminders.ts), survives restart.
 * Resolves true when a host took the list; false in a plain browser (the open Todos screen's
 * own check is then the only reminder).
 */
export async function syncNativeTaskReminders(
  reminders: NativeTaskReminder[]
): Promise<boolean> {
  const android = getTauriAndroidRaw();
  if (android?.syncTaskReminders) {
    try {
      return (
        android.syncTaskReminders(JSON.stringify(reminders)) ===
        reminders.length
      );
    } catch {
      return false;
    }
  }
  return syncDesktopTaskReminders(reminders);
}

/** A press on a reminder's Android notification. */
export interface ReminderAction {
  /** Id of the reminder, starting with the todo's id and the date of the alert. */
  id: string;
  action: 'done' | 'snooze';
  /** Snooze: when it rings again. */
  untilMs?: number;
}

/** Takes the presses the phone has kept since the last call. Those on habits go to the habits. */
export function consumeReminderActions(): ReminderAction[] {
  try {
    const json = getTauriAndroidRaw()?.consumeReminderActionsJson?.();
    const presses = json ? (JSON.parse(json) as ReminderAction[]) : [];
    const isHabit = (press: ReminderAction) =>
      press.id.startsWith(HABIT_PREFIX);
    addHabitPresses(presses.filter(isHabit));
    return presses.filter(press => !isHabit(press));
  } catch {
    return [];
  }
}
