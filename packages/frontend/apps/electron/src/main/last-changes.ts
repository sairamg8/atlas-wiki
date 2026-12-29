import { app, BrowserWindow, type WebContents } from 'electron';
import { Subject } from 'rxjs';

/** Longest time the app goes on after a person closed it. */
const LIMIT_MS = 10_000;

/** Every tab of a signed-in person sends what is not in Google Drive yet. */
export const sendLastChanges$ = new Subject<void>();

const tabs = new Set<WebContents>();
/** The tabs that still send; null while the app is in use. */
let sending: Set<WebContents> | null = null;
let limit: ReturnType<typeof setTimeout> | undefined;

/** Called by a tab: from now on it answers `sendLastChanges$`, or no longer. */
export function setSendsLastChanges(tab: WebContents, sends: boolean) {
  if (!sends) {
    tabs.delete(tab);
    lastChangesSent(tab);
  } else if (!tabs.has(tab)) {
    tabs.add(tab);
    tab.once('destroyed', () => setSendsLastChanges(tab, false));
  }
}

export function lastChangesSent(tab: WebContents) {
  if (sending?.delete(tab) && !sending.size) app.quit();
}

/**
 * The app is about to quit. True when it has to go on without a window until
 * the last changes are in Google Drive: then it quits by itself. A second
 * quit does not wait.
 */
export function sendLastChanges() {
  if (sending || !tabs.size) return false;
  sending = new Set(tabs);
  for (const window of BrowserWindow.getAllWindows()) window.hide();
  limit = setTimeout(() => app.quit(), LIMIT_MS);
  sendLastChanges$.next();
  return true;
}

/** The databases are gone, so no tab can send anything any more. */
export function sendNothing() {
  tabs.clear();
}

/** The person opened the window again meanwhile. */
export function stayOpen() {
  clearTimeout(limit);
  sending = null;
}
