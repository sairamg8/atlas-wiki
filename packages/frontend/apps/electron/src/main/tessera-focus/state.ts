/**
 * Keep-alive flags for the Todos focus/break timers. Separate from ./index so the main window
 * can read them without an import cycle (index needs showMainWindow from main-window).
 */
let focusKeepAlive = false;
let breakKeepAlive = false;
let remindersPending = false;

export function setRemindersPending(pending: boolean) {
  remindersPending = pending;
}

export function setFocusKeepAlive(on: boolean) {
  focusKeepAlive = on;
}

export function setBreakKeepAlive(on: boolean) {
  breakKeepAlive = on;
}

/** Closing a window must leave scheduled alarms running. Explicit quit still exits. */
export function isTesseraFocusKeepAlive(): boolean {
  return focusKeepAlive || breakKeepAlive || remindersPending;
}
