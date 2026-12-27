/**
 * Tessera Todos focus/break timers, kept alive in the Electron main process.
 *
 * The Todos screen ticks in the renderer, but a hidden or throttled window can fire its end-of-time
 * alarm late (or never, once the app quits). The renderer mirrors its timer here through the same
 * command names the old Tauri build used (`sync_desktop_focus_alarm`, ...; see tessera-module
 * services/native/tauriAndroidAdapter.ts `getTauriInvoke`). Main then:
 *   - fires a system notification at the exact end time, even with the window hidden;
 *   - reports `isTesseraFocusKeepAlive()` so closing the window hides it instead of quitting
 *     while a focus or break is running (see windows-manager/main-window.ts).
 */
import type { Notification } from 'electron';

import type { NamespaceHandlers } from '../type';
import { showTesseraNotification } from './notify';
import { syncTaskReminders } from './reminders';
import { setBreakKeepAlive, setFocusKeepAlive } from './state';
import { runAt } from './wall-clock-timer';

export { restoreTaskReminders } from './reminders';
export { isTesseraFocusKeepAlive } from './state';

export interface FocusAlarmArgs {
  running?: boolean;
  delayMs?: number;
  taskTitle?: string;
  /** True while a focus session is running at all (overtime included). */
  keepAlive?: boolean;
}

export interface BreakAlarmArgs {
  running?: boolean;
  delayMs?: number;
  label?: string;
}

// No focus is anywhere near this long.
const MAX_DELAY_MS = 24 * 60 * 60 * 1000;

let cancelFocusTimer = () => {};
let cancelBreakTimer = () => {};
let focusNotification: Notification | null = null;

function notify(title: string, body: string, isFocus = false) {
  const n = showTesseraNotification(title, body);
  if (isFocus) focusNotification = n;
}

function syncFocusAlarm(args: FocusAlarmArgs = {}) {
  cancelFocusTimer();
  const delayMs = Math.max(
    0,
    Math.min(MAX_DELAY_MS, Number(args.delayMs) || 0)
  );
  const running = Boolean(args.running) && delayMs > 0;
  // Older callers send no keepAlive: a running countdown still counts as running.
  setFocusKeepAlive(args.keepAlive ?? running);
  if (!running) return;
  const title = args.taskTitle || 'Deep Focus';
  cancelFocusTimer = runAt(Date.now() + delayMs, () => {
    setFocusKeepAlive(false);
    notify('Focus complete', `${title}: time is up.`, true);
  });
}

function syncBreakAlarm(args: BreakAlarmArgs = {}) {
  cancelBreakTimer();
  const delayMs = Math.max(
    0,
    Math.min(MAX_DELAY_MS, Number(args.delayMs) || 0)
  );
  const running = Boolean(args.running) && delayMs > 0;
  setBreakKeepAlive(running);
  if (!running) return;
  const label = args.label || 'Recharge Break';
  cancelBreakTimer = runAt(Date.now() + delayMs, () => {
    setBreakKeepAlive(false);
    notify('Break over', `${label} has ended.`);
  });
}

function dismissFocusAlarm() {
  // The renderer silences an old alert immediately after starting a timer.
  // Only syncFocusAlarm may cancel the pending countdown.
  focusNotification?.close();
  focusNotification = null;
}

export const tesseraFocusHandlers = {
  syncFocusAlarm: async (_e, args?: FocusAlarmArgs) => syncFocusAlarm(args),
  dismissFocusAlarm: async () => dismissFocusAlarm(),
  syncBreakAlarm: async (_e, args?: BreakAlarmArgs) => syncBreakAlarm(args),
  syncTaskReminders: async (_e, reminders?: unknown) =>
    syncTaskReminders(reminders),
  sendNotification: async (_e, args?: { title?: string; body?: string }) =>
    notify(args?.title || 'Atlas Wiki', args?.body || ''),
  // The tray keeps its own tooltip; accepted so the renderer call does not error.
  setTrayStatus: async () => undefined,
} satisfies NamespaceHandlers;
