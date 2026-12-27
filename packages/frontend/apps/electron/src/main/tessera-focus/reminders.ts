/**
 * Todo reminders ("remind me N minutes before"), kept in the Electron main process.
 *
 * The Todos screen only checks reminders while it is open. The renderer therefore hands every
 * upcoming reminder to main (`syncTaskReminders`, see tessera-module
 * services/native/taskReminderBridge.ts). Main fires each one as a system notification at the
 * exact time, whichever screen is open or with the window hidden. The list is saved to userData
 * and re-armed at startup, so reminders survive a restart without the Todos screen being opened.
 *
 * A reminder that came due while the laptop slept or the app was closed is shown afterwards. The
 * renderer keeps listing it for a day while its todo is open, so one that is missing from a new
 * list was completed, deleted or moved and stays silent.
 *
 * A reminder follows the wall clock: "09:00" is 09:00 wherever the laptop is.
 *
 * A reminder with `everyMin` rings again and again until `untilMs`, or until it leaves the list.
 *
 * One with `days` comes again on those days of the week, also when the renderer never sends a new
 * list, see ./next-dates.
 */
import fs from 'node:fs';
import path from 'node:path';

import { app, type Notification } from 'electron';

import { logger } from '../logger';
import { withNextDates } from './next-dates';
import { showTesseraNotification } from './notify';
import { setRemindersPending } from './state';
import { MISSED_LIMIT_MS, type TaskReminder } from './task-reminder';
import { runAt } from './wall-clock-timer';

const MAX_REMINDERS = 500;
// A new reminder can come due on its way here. One that is older was past when it was made.
const LATE_ARRIVAL_MS = 60_000;
const ZONE_CHECK_MS = 60_000;

// Null until the saved list has been read.
let reminders: Map<string, TaskReminder> | null = null;
let cancelTimer = () => {};
// Notifications of repeated reminders: each ring takes the place of the last one.
const ringing = new Map<string, Notification>();

function storePath() {
  return path.join(app.getPath('userData'), 'tessera-reminders.json');
}

function sanitize(input: unknown): TaskReminder[] {
  if (!Array.isArray(input)) return [];
  const out: TaskReminder[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const atMs = Number(r.atMs);
    if (typeof r.id !== 'string' || !Number.isFinite(atMs)) continue;
    out.push({
      id: r.id,
      atMs,
      title: typeof r.title === 'string' ? r.title : 'Todo reminder',
      body: typeof r.body === 'string' ? r.body : '',
      everyMin: Math.max(0, Number(r.everyMin) || 0),
      untilMs: Number(r.untilMs) || 0,
      days: /^(?=.*1)[01]{7}$/.test(String(r.days)) ? String(r.days) : '',
      // `settled` is from files written by older versions.
      nextMs:
        r.settled === true || r.nextMs === null
          ? null
          : Number(r.nextMs) || atMs,
    });
    if (out.length >= MAX_REMINDERS) break;
  }
  return out;
}

function load(): Map<string, TaskReminder> {
  try {
    const file = storePath();
    if (!fs.existsSync(file)) return new Map();
    const saved = sanitize(JSON.parse(fs.readFileSync(file, 'utf8')));
    return new Map(saved.map(r => [r.id, r]));
  } catch (err) {
    logger.error('tessera-focus: cannot restore reminders', err);
    return new Map();
  }
}

function save(list: Map<string, TaskReminder>) {
  try {
    const target = storePath();
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...list.values()]));
    fs.renameSync(tmp, target);
  } catch (err) {
    logger.error('tessera-focus: cannot save reminders', err);
  }
}

/** The first ring after `now`, or null when there is none left. */
function nextRing(r: TaskReminder, now: number): number | null {
  if (r.atMs > now) return r.atMs;
  if (!r.everyMin) return null;
  const every = r.everyMin * 60_000;
  const next = r.atMs + (Math.floor((now - r.atMs) / every) + 1) * every;
  return next < r.untilMs ? next : null;
}

/** The todo's date and time in the current time zone. An id starts with "todo|date|time|lead". */
function dueOf(r: TaskReminder): Date {
  const [, date, time] = r.id.split('|');
  return new Date(`${date}T${time}`);
}

/** Moves a reminder along with the time zone. A snooze ends at the same moment everywhere. */
function toLocalTime(r: TaskReminder) {
  const due = dueOf(r).getTime();
  const lead = Number(r.id.split('|')[3]);
  if (Number.isNaN(due + lead) || r.id.includes('|snoozed')) return;
  const move = due - lead * 60_000 - r.atMs;
  r.atMs += move;
  if (r.everyMin) r.untilMs += move;
  if (r.nextMs !== null) r.nextMs += move;
}

/**
 * "Due now" and "Due in 10 min" are wrong in a late one: "Due at 09:00", with the day if that is
 * not today.
 */
function bodyAt(r: TaskReminder, now: number): string {
  if (now - r.atMs <= LATE_ARRIVAL_MS) return r.body;
  const due = dueOf(r);
  if (Number.isNaN(due.getTime())) return r.body;
  const day =
    due.toDateString() === new Date(now).toDateString()
      ? ''
      : `${due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} `;
  return `Due ${day}at ${r.id.split('|')[2]}`;
}

function show(r: TaskReminder, now: number) {
  const shown = showTesseraNotification(r.title, bodyAt(r, now));
  if (!r.everyMin) return;
  stopRinging(r.id);
  if (shown) ringing.set(r.id, shown);
}

function stopRinging(id: string) {
  ringing.get(id)?.close();
  ringing.delete(id);
}

/** Show what is due and wait for the next one. Returns how many are still waiting. */
function arm(list: Map<string, TaskReminder>): number {
  cancelTimer();
  // Node keeps the time zone it started with. Changing this variable makes it look again.
  if (!process.env.TZ) delete process.env.TZ;
  const now = Date.now();
  for (const r of list.values()) if (r.nextMs !== null) toLocalTime(r);
  const renewed = withNextDates([...list.values()], now);
  if (renewed) {
    list.clear();
    for (const r of renewed) list.set(r.id, r);
    for (const id of ringing.keys()) if (!list.has(id)) stopRinging(id);
    save(list);
  }
  const due = [...list.values()].filter(
    r => r.nextMs !== null && r.nextMs <= now
  );
  if (due.length) {
    for (const r of due) r.nextMs = nextRing(r, now);
    // Saved first, so a crash cannot make one show twice.
    save(list);
    for (const r of due) {
      const end = r.everyMin ? r.untilMs : r.atMs + MISSED_LIMIT_MS;
      if (now <= end) show(r, now);
    }
  }
  const waiting = [...list.values()].flatMap(r => r.nextMs ?? []);
  setRemindersPending(waiting.length > 0);
  if (waiting.length) {
    const next = Math.min(now + ZONE_CHECK_MS, ...waiting);
    cancelTimer = runAt(next, () => arm(list));
  }
  return waiting.length;
}

/** Replace the whole reminder list: called by the renderer whenever todos change. */
export function syncTaskReminders(input: unknown) {
  // The renderer can be faster than the restore at startup.
  const previous = reminders ?? load();
  const now = Date.now();
  const next = new Map<string, TaskReminder>();
  // Remember what was shown, in case its todo is reopened or moved back. Until then it does not
  // come again.
  for (const r of previous.values()) {
    if (r.nextMs === null && now - r.atMs <= MISSED_LIMIT_MS)
      next.set(r.id, { ...r, days: '' });
  }
  for (const r of sanitize(input)) {
    const known = previous.get(r.id);
    if (known?.atMs === r.atMs) r.nextMs = known.nextMs;
    // The same reminder gets a new time when the time zone changes.
    else if (known?.nextMs === null && r.atMs <= now) r.nextMs = null;
    else if (known || now - r.atMs <= LATE_ARRIVAL_MS) r.nextMs = r.atMs;
    else r.nextMs = nextRing(r, now);
    next.set(r.id, r);
  }
  for (const id of ringing.keys()) if (!next.has(id)) stopRinging(id);
  reminders = next;
  save(next);
  return arm(next);
}

/** Startup: show what was missed and re-arm the reminders saved by the last sync. */
export function restoreTaskReminders() {
  reminders = load();
  logger.info(`tessera-focus: ${arm(reminders)} todo reminder(s) armed`);
}
