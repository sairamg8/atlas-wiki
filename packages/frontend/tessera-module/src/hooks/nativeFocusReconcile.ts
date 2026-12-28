import type { ActiveFocusState } from "@tessera/core";
import { enterOvertime, pauseActiveFocus, tickActiveFocus, toggleFocusPause } from "@tessera/core";
import type { PendingNativeFocusAction } from "../services/nativeBridge";

/**
 * The page may have kept counting after the button press and stopped the focus at its target.
 * Go back to the focus as it was at `atMs`, still running.
 */
function undoLaterFinish(focus: ActiveFocusState, atMs: number): ActiveFocusState {
  const stoppedAtTarget =
    !focus.running && focus.completedSoundPlayed && focus.remainingSec === 0 && !focus.isOvertime && !focus.lastPauseAt;
  if (!stoppedAtTarget) return focus;
  const pausedMs = focus.interruptions.reduce((sum, p) => sum + ((p.resumedAt ?? p.pausedAt) - p.pausedAt), 0);
  const activeMs = Math.max(0, atMs - focus.startedAt - pausedMs);
  if (activeMs >= focus.accumulatedActiveMs) return focus;
  return { ...focus, running: true, completedSoundPlayed: false, accumulatedActiveMs: activeMs, lastResumedAt: atMs };
}

export function replayPendingNativeFocusActions(
  initial: ActiveFocusState | null,
  actions: PendingNativeFocusAction[],
  deviceId: string
): { next: ActiveFocusState | null; completeRequested: boolean; completedAt: number | null } {
  let cur = initial;
  let completedAt: number | null = null;

  for (const item of actions) {
    const atMs = typeof item.atMs === "number" && Number.isFinite(item.atMs) ? item.atMs : Date.now();
    // A press from before this focus started was meant for an earlier one.
    if (!cur || atMs < cur.startedAt) continue;
    cur = undoLaterFinish(cur, atMs);
    if (item.action === "complete") {
      // Stop counting at the press. The wait until the app is opened is not a pause, so leave none open.
      if (cur.running) cur = { ...pauseActiveFocus(tickActiveFocus(cur, atMs).next, atMs), lastPauseAt: null };
      completedAt = atMs;
      break;
    }

    if (item.action === "continue_ot") {
      cur = { ...enterOvertime(cur, atMs), deviceId };
      continue;
    }

    if (item.action === "toggle_pause") {
      if (cur.running) {
        const ticked = tickActiveFocus(cur, atMs).next;
        if (!ticked.running && ticked.completedSoundPlayed && ticked.remainingSec === 0 && !ticked.isOvertime) {
          cur = { ...ticked, deviceId };
        } else {
          cur = { ...toggleFocusPause(ticked, atMs), deviceId };
        }
      } else {
        cur = { ...toggleFocusPause(cur, atMs), deviceId };
      }
    }
  }

  return { next: cur, completeRequested: completedAt !== null, completedAt };
}
