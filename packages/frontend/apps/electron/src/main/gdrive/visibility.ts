import { app, BrowserWindow } from 'electron';
import { BehaviorSubject } from 'rxjs';

/**
 * Whether no app window is on screen. Drive sync runs in a hidden background
 * worker window, whose own `document.visibilityState` is always "hidden", so
 * without this the desktop polled Drive at the background rate (30 s) even
 * while the user was looking at a note.
 */
export const appHidden$ = new BehaviorSubject(true);

function computeHidden() {
  // Worker windows are never shown, so only real app windows count.
  return !BrowserWindow.getAllWindows().some(
    w => !w.isDestroyed() && w.isVisible() && !w.isMinimized()
  );
}

let watching = false;

export function watchAppVisibility() {
  if (watching) return;
  watching = true;
  const update = () => {
    const hidden = computeHidden();
    if (hidden !== appHidden$.value) appHidden$.next(hidden);
  };
  // Window state settles after the event fires.
  const later = () => setImmediate(update);
  const hook = (w: BrowserWindow) => {
    w.on('show', later);
    w.on('hide', later);
    w.on('minimize', later);
    w.on('restore', later);
    w.on('closed', later);
  };
  app.on('browser-window-created', (_event, w) => {
    hook(w);
    later();
  });
  BrowserWindow.getAllWindows().forEach(hook);
  update();
}
