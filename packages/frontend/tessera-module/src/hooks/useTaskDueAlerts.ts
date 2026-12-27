import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { TesseraItem, TonePreset, ToneSettings } from '@tessera/core';
import { playInOneTab } from '../services/alarmTabs';
import { AudioEngine } from '../services/audio';
import {
  habitReminders,
  habitRemindersVersion,
  onHabitReminders,
} from '../services/habitReminders';
import { isAndroidNative } from '../services/native/tauriAndroidAdapter';
import { askForReminderNotifications } from './androidFocusPermissions';
import { syncNativeTaskReminders } from '../services/native/taskReminderBridge';
import {
  lastRing,
  SNOOZE_MIN,
  todoAlerts,
  upcomingTaskReminders,
} from '../services/taskReminders';
import type { ShowToastOptions } from './useAppState';

const FIRED_ALERTS_KEY = 'tessera_fired_task_alerts_v1';

function loadFiredAlerts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FIRED_ALERTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const pruned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && ts >= cutoff) pruned[k] = ts;
    }
    return pruned;
  } catch {
    return {};
  }
}

function saveFiredAlerts(map: Record<string, number>) {
  try {
    localStorage.setItem(FIRED_ALERTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function useNativeTaskReminders(
  items: TesseraItem[],
  storageHydrated: boolean,
  tone: TonePreset
) {
  // True once Electron main or Android AlarmManager holds the reminders (they post the system
  // notification then, even with Todos closed; this hook keeps only the in-app toast).
  const nativeRemindersRef = useRef(false);

  // Hand off before navigation or backgrounding can cancel a JS timeout.
  // Never replace the OS list with a temporary empty snapshot at startup.
  const lastSchedule = useRef<string | undefined>(undefined);
  // Reminders are due by the local clock: look again when the app comes back,
  // the time zone may have changed.
  const [returns, setReturns] = useState(0);
  useEffect(() => {
    const onReturn = () => setReturns(count => count + 1);
    window.addEventListener('focus', onReturn);
    return () => window.removeEventListener('focus', onReturn);
  }, []);
  const habits = useSyncExternalStore(onHabitReminders, habitRemindersVersion);
  useEffect(() => {
    if (!storageHydrated) return;
    const now = Date.now();
    // The host replaces its whole list: one without the habits would silence them.
    const reminders = [
      ...upcomingTaskReminders(items, now),
      ...habitReminders(now),
    ].map(r => ({ ...r, tone }));
    const key = JSON.stringify(reminders);
    if (lastSchedule.current === key) return;
    lastSchedule.current = key;
    void syncNativeTaskReminders(reminders).then(ok => {
      if (lastSchedule.current !== key) return;
      nativeRemindersRef.current = ok;
      if (!ok) lastSchedule.current = undefined;
      else if (reminders.length) void askForReminderNotifications();
    });
  }, [habits, items, returns, storageHydrated, tone]);

  return nativeRemindersRef;
}

export function useTaskDueAlerts(params: {
  items: TesseraItem[];
  storageHydrated: boolean;
  nativeRemindersRef: { current: boolean };
  soundEnabled: boolean;
  toneSettings?: ToneSettings;
  onShowToast: (message: string, opts?: ShowToastOptions) => void;
  onSelectItem: (id: string) => void;
  onSnooze: (id: string) => void;
}) {
  const {
    items,
    storageHydrated,
    soundEnabled,
    toneSettings,
    onShowToast,
    onSelectItem,
    onSnooze,
  } = params;
  const onShowToastRef = useRef(onShowToast);
  const onSelectItemRef = useRef(onSelectItem);
  const onSnoozeRef = useRef(onSnooze);
  const toneSettingsRef = useRef(toneSettings);
  const firedAlertsRef = useRef<Record<string, number> | null>(null);
  onShowToastRef.current = onShowToast;
  onSelectItemRef.current = onSelectItem;
  onSnoozeRef.current = onSnooze;
  toneSettingsRef.current = toneSettings;
  const { nativeRemindersRef } = params;
  useEffect(() => {
    if (!storageHydrated) return;
    if (firedAlertsRef.current === null) {
      firedAlertsRef.current = loadFiredAlerts();
    }
    const checkDueAlerts = () => {
      const now = Date.now();
      const fired = firedAlertsRef.current ?? {};
      let changed = false;

      for (const alert of todoAlerts(items, now)) {
        const { item } = alert;
        const ring = lastRing(alert, now);
        // Sorted by time: the rest is still to come.
        if (ring === null) break;
        // A single alert is worth showing until 10 minutes after the due time.
        const lateMin = alert.everyMin ?? (item.alertBeforeMin ?? 0) + 10;
        if (now > ring + lateMin * 60_000) continue;

        const sig = alert.everyMin ? `${alert.id}|${ring}` : alert.id;
        if (fired[sig]) continue;

        fired[sig] = now;
        const native = nativeRemindersRef.current;
        const denied =
          !native &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'denied';
        const warning = denied ? ' · Notifications are off' : '';
        onShowToastRef.current(
          `Reminder: ${item.title} — ${alert.body}${warning}`,
          {
            queue: changed,
            durationMs: 10_000,
            actionLabel: `Snooze ${SNOOZE_MIN} min`,
            onAction: () => onSnoozeRef.current(item.id),
          }
        );

        changed = true;
        // The Android notification already rings; a second (web) tone would double it.
        if (soundEnabled && !(native && isAndroidNative())) {
          playInOneTab(sig, () =>
            AudioEngine.playCompletionTone(toneSettingsRef.current)
          );
        }

        if (
          !native &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            const n = new Notification(`Atlas Wiki: ${item.key}`, {
              body: `${item.title} (${alert.body})`,
              tag: sig,
            });
            n.onclick = () => {
              n.close();
              window.focus();
              onSelectItemRef.current(item.id);
            };
          } catch {
            // ignore notification errors
          }
        }
      }

      if (changed) {
        firedAlertsRef.current = fired;
        saveFiredAlerts(fired);
      }
    };

    checkDueAlerts();
    const timer = window.setInterval(checkDueAlerts, 15_000);
    return () => window.clearInterval(timer);
  }, [items, soundEnabled, storageHydrated]);
}
