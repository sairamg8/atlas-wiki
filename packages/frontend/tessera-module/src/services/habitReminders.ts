import type { ReminderAction } from './native/taskReminderBridge.ts';
import type { NativeTaskReminder } from './taskReminders.ts';

/**
 * Where the habits (core/src/modules/habits) meet the alarms of the todos. The phone and the
 * desktop app keep one list of reminders and replace it as a whole, so the alarms of habits go out
 * together with those of the todos, see useNativeTaskReminders. Presses on them come back here.
 */
export const HABIT_PREFIX = 'habit/';

type Compute = (now: number) => NativeTaskReminder[];
let compute: Compute = () => [];
let version = 0;
const listeners = new Set<() => void>();

export const habitReminders: Compute = now => compute(now);

/** Hands over how to list the alarms of all habits. */
export function setHabitReminders(next: Compute) {
  compute = next;
  refreshHabitReminders();
}

/** Call it after a change to the habits. */
export function refreshHabitReminders() {
  version++;
  listeners.forEach(listener => listener());
}

export const habitRemindersVersion = () => version;

export function onHabitReminders(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Done and Snooze on alarms of habits. They wait here until the workspace of the habit is open. */
const PRESSES_KEY = 'atlas_habit_presses_v1';
/** Those that did not fit into a full localStorage. The phone has forgotten them already. */
let unsaved: ReminderAction[] = [];

export const waitingHabitPresses = () => [...savedPresses(), ...unsaved];

function savedPresses(): ReminderAction[] {
  try {
    return JSON.parse(localStorage.getItem(PRESSES_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function addHabitPresses(presses: ReminderAction[]) {
  if (!presses.length) return;
  try {
    save([...waitingHabitPresses(), ...presses]);
    unsaved = [];
  } catch {
    unsaved.push(...presses);
  }
  refreshHabitReminders();
}

/** A press in another tab of the desktop app. Only its own listeners hear {@link addHabitPresses}. */
export function onOtherTabPresses(listener: () => void): () => void {
  const heard = (e: StorageEvent) => void (e.key === PRESSES_KEY && listener());
  window.addEventListener('storage', heard);
  return () => window.removeEventListener('storage', heard);
}

/** Returns the presses with this start of their id, and forgets them. */
export function takeHabitPresses(prefix: string): ReminderAction[] {
  const isTaken = (press: ReminderAction) => press.id.startsWith(prefix);
  const isLeft = (press: ReminderAction) => !isTaken(press);
  const taken = waitingHabitPresses().filter(isTaken);
  const saved = savedPresses();
  // A shorter list always fits.
  if (saved.some(isTaken)) save(saved.filter(isLeft));
  unsaved = unsaved.filter(isLeft);
  return taken;
}

function save(presses: ReminderAction[]) {
  localStorage.setItem(PRESSES_KEY, JSON.stringify(presses));
}
