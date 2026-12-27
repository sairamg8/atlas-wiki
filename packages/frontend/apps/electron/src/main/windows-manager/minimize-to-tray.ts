import type { BrowserWindow } from 'electron';

const SETTLE_MS = 150;
const MAX_WAITS = 10;

/**
 * Linux draws the system title bar, so its minimize button never reaches
 * handleMinimizeApp (ui/handlers.ts), which honours "Minimize to tray".
 *
 * Under X11 the desktop remembers a window hidden while minimized as minimized
 * and minimizes it again as soon as it is reopened, so it could never be
 * reopened. Restore it first, and hide once the desktop has caught up: hiding
 * on the restore event itself is too early. Wayland may report no restore.
 *
 * A window that does not restore is left minimized, where the dock still has it.
 */
export function minimizeToTray(window: BrowserWindow, enabled: () => boolean) {
  let pending: NodeJS.Timeout | undefined;
  const stop = () => {
    clearTimeout(pending);
    pending = undefined;
  };
  const hideWhenSettled = (waits = MAX_WAITS) => {
    stop();
    pending = setTimeout(() => {
      pending = undefined;
      if (window.isDestroyed()) return;
      if (!window.isMinimized()) window.hide();
      else if (waits > 1) hideWhenSettled(waits - 1);
    }, SETTLE_MS);
  };
  window.on('minimize', () => {
    if (!enabled()) return;
    window.restore();
    hideWhenSettled();
  });
  window.on('restore', () => {
    if (pending) hideWhenSettled();
  });
  // Opened again during the wait, for example by a reminder. restore() above
  // does not report this event.
  window.on('show', stop);
}
