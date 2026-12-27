import { atlasBus } from '@atlas/shared';
import {
  type ActiveFocusState,
  enterOvertime,
  formatFocusDisplay,
  toggleFocusPause,
} from '@tessera/core';
import {
  loadActiveFocus,
  saveActiveFocus,
  saveActiveFocusUpdatedAt,
} from './clientStorageFocus.ts';
import { loadPreferences } from './clientStoragePrefs.ts';
import { loadSnapshot, loadSyncState } from './clientStorageSnapshot.ts';
import { syncAndroidFocusNotification } from './native/focusAlarmAndroid.ts';
import { syncDesktopFocusNotification } from './native/focusAlarmDesktop.ts';

/**
 * Focus controls for code outside the Todos screen (the shell sidebar). The persisted focus is
 * wall-clock based, so reading it from localStorage gives the live remaining / overtime time
 * whether or not Todos is mounted.
 */

/** Dispatched on this window after a write here; `storage` only fires in other windows. */
export const FOCUS_CHANGED_EVENT = 'tessera:focus-changed';

/** Time is up and the user has not chosen overtime or extend yet. */
export function isFocusTimeUp(focus: ActiveFocusState): boolean {
  return (
    !focus.running &&
    focus.completedSoundPlayed &&
    focus.remainingSec === 0 &&
    !focus.isOvertime
  );
}

export interface FocusGlance {
  itemId: string;
  /** The focused todo's name; null while it has not arrived on this device. */
  title: string | null;
  /** "12:34", or "+03:10 OT" in overtime. */
  clock: string;
  running: boolean;
  overtime: boolean;
  timeUp: boolean;
}

export function readFocusGlance(): FocusGlance | null {
  const focus = loadActiveFocus();
  if (!focus) return null;
  return {
    itemId: focus.itemId,
    title: focusItemTitle(focus.itemId),
    clock: formatFocusDisplay(focus),
    running: focus.running,
    overtime: focus.isOvertime,
    timeUp: isFocusTimeUp(focus),
  };
}

/** The task title, from the live todos of TodosProvider, else (before it is ready) the stored ones. */
export function focusItemTitle(itemId: string): string | null {
  const live = atlasBus.getTesseraState<{
    items?: { id: string; title?: string }[];
  }>()?.snapshot;
  const items = live?.items ?? loadSnapshot().items;
  return items.find(it => it.id === itemId)?.title ?? null;
}

/**
 * Pause / resume the running focus; when time is up, start overtime. Goes through Todos when it
 * is mounted in this window. Otherwise writes the stored focus and re-syncs the native alarm, so
 * a paused focus does not ring. Todos in other windows picks the write up from `storage`.
 */
export function toggleFocusFromShell(now: number = Date.now()): void {
  if (atlasBus.toggleTesseraFocus()) return;
  const focus = loadActiveFocus();
  if (!focus) return;
  const next = isFocusTimeUp(focus)
    ? enterOvertime(focus, now)
    : toggleFocusPause(focus, now);
  saveActiveFocus(next);
  saveActiveFocusUpdatedAt(now);
  window.dispatchEvent(new Event(FOCUS_CHANGED_EVENT));
  syncFocusAlarm(next);
}

/** Hands a focus changed outside the Todos screen to the system's alarm and notification. */
export function syncFocusAlarm(next: ActiveFocusState | null): void {
  if (next && next.deviceId !== loadSyncState().deviceId) return; // another device owns the alarm
  const tones = loadPreferences().toneSettings;
  const title = (next && focusItemTitle(next.itemId)) ?? undefined;
  const durationSec = tones?.alarmDurationSec ?? 45;
  const volume = tones?.alarmVolume ?? 85;
  syncDesktopFocusNotification(next, title, durationSec, volume);
  void syncAndroidFocusNotification(
    next,
    title,
    durationSec,
    volume,
    tones?.preset ?? 'chime',
    Boolean(tones?.overtimeNudge15m)
  ).catch(() => {});
}
