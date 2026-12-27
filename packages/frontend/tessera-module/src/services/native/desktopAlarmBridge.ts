import type { TauriInvokeFn } from './types.ts';
import { getTauriInvoke, isAndroidNative } from './tauriAndroidAdapter.ts';

/**
 * Desktop focus/break alarm channel.
 *
 * The old Tauri build answered `sync_desktop_focus_alarm` & co. in Rust. Inside the AFFiNE-based
 * Electron app the same commands go to the main process (`window.__apis.tesseraFocus`, see
 * apps/electron/src/main/tessera-focus), which keeps the timer alive while the window is hidden and
 * keeps the app running in the background while a focus or break runs.
 *
 * Kept separate from `getTauriInvoke`: storage and OAuth also use that, and Electron has no
 * answer for their commands.
 */
interface ElectronFocusApis {
  syncFocusAlarm: (args?: Record<string, unknown>) => Promise<unknown>;
  dismissFocusAlarm: () => Promise<unknown>;
  syncBreakAlarm: (args?: Record<string, unknown>) => Promise<unknown>;
  sendNotification: (args?: Record<string, unknown>) => Promise<unknown>;
  setTrayStatus: (args?: Record<string, unknown>) => Promise<unknown>;
  /** Missing in Electron builds older than the todo-reminder change. */
  syncTaskReminders?: (reminders: unknown[]) => Promise<unknown>;
}

function getElectronFocusApis(): ElectronFocusApis | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    __apis?: { tesseraFocus?: ElectronFocusApis };
  };
  return w.__apis?.tesseraFocus ?? null;
}

function electronInvoke(api: ElectronFocusApis): TauriInvokeFn {
  const routes: Record<
    string,
    (args?: Record<string, unknown>) => Promise<unknown>
  > = {
    sync_desktop_focus_alarm: args => api.syncFocusAlarm(args),
    dismiss_desktop_focus_alarm: () => api.dismissFocusAlarm(),
    sync_desktop_break_alarm: args => api.syncBreakAlarm(args),
    send_desktop_notification: args => api.sendNotification(args),
    set_desktop_tray_status: args => api.setTrayStatus(args),
  };
  return (<T>(cmd: string, args?: Record<string, unknown>) => {
    const route = routes[cmd];
    if (!route)
      return Promise.reject(new Error(`No desktop handler for ${cmd}`));
    return route(args) as Promise<T>;
  }) as TauriInvokeFn;
}

/** Invoke for the desktop alarm commands: Tauri when present, else the Electron main process. */
export function getDesktopAlarmInvoke(): TauriInvokeFn | null {
  if (isAndroidNative()) return null;
  const tauri = getTauriInvoke();
  if (tauri) return tauri;
  const api = getElectronFocusApis();
  return api ? electronInvoke(api) : null;
}

/** True when a desktop host (Tauri or Electron) owns focus/break alarms and notifications. */
export function hasDesktopAlarmBridge(): boolean {
  return getDesktopAlarmInvoke() !== null;
}

/** Todo reminders to the Electron main process; false when there is no Electron host. */
export async function syncDesktopTaskReminders(
  reminders: unknown[]
): Promise<boolean> {
  const api = getElectronFocusApis();
  if (!api?.syncTaskReminders) return false;
  try {
    const count = await api.syncTaskReminders(reminders);
    return typeof count === 'number' && Number.isFinite(count) && count >= 0;
  } catch {
    return false;
  }
}
