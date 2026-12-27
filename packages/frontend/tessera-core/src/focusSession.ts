import type { ActiveFocusState, FocusSession, Interruption, TesseraItem } from "./types.ts";

/** Computes exact wall-clock active milliseconds including any currently running segment. */
export function computeActiveElapsedMs(state: ActiveFocusState, nowTs: number = Date.now()): number {
  const baseMs = state.accumulatedActiveMs ?? state.activeElapsedSec * 1000;
  if (!state.running || !state.lastResumedAt) return baseMs;
  return baseMs + Math.max(0, nowTs - state.lastResumedAt);
}

/** Minutes already spent on the estimate. A repeating todo logs every day, so each day starts at 0. */
export function loggedTowardEstimate(item: Pick<TesseraItem, "loggedMin" | "repeat">): number {
  return item.repeat || !Number.isFinite(item.loggedMin) ? 0 : Math.max(0, item.loggedMin);
}

/** Creates a fresh single-task focus state anchored to wall-clock time. */
export function createActiveFocus(
  item: TesseraItem,
  nowTs: number = Date.now(),
  deviceId = "web"
): ActiveFocusState {
  const estMin = Math.min(480, Math.max(1, Math.round(Number.isFinite(item.estimatedMin) ? item.estimatedMin : 25)));
  const safeLogged = loggedTowardEstimate(item);
  const remainingMin = Math.max(1, estMin - Math.min(estMin - 1, safeLogged));
  const plannedSec = remainingMin * 60;
  return {
    itemId: item.id,
    workspaceId: item.workspaceId,
    plannedSec,
    remainingSec: plannedSec,
    overtimeSec: 0,
    isOvertime: false,
    completedSoundPlayed: false,
    activeElapsedSec: 0,
    accumulatedActiveMs: 0,
    lastResumedAt: nowTs,
    deviceId,
    running: true,
    startedAt: nowTs,
    lastPauseAt: null,
    interruptions: []
  };
}

/**
 * The time the timer stands still until `nowTs`: a pause by the user, or the wait between "time is up" and the answer.
 * Such a wait is kept with 0 seconds, so the minutes count for the right day and nothing counts as a pause.
 */
function closeGap(state: ActiveFocusState, nowTs: number): Interruption[] {
  if (state.running) return state.interruptions;
  if (state.lastPauseAt) {
    const durationSeconds = Math.max(1, Math.round((nowTs - state.lastPauseAt) / 1000));
    return [...state.interruptions, { pausedAt: state.lastPauseAt, resumedAt: nowTs, durationSeconds }];
  }
  const gapsMs = state.interruptions.reduce((sum, gap) => sum + ((gap.resumedAt ?? gap.pausedAt) - gap.pausedAt), 0);
  const stoppedAt = state.startedAt + gapsMs + computeActiveElapsedMs(state, nowTs);
  if (stoppedAt >= nowTs) return state.interruptions;
  return [...state.interruptions, { pausedAt: stoppedAt, resumedAt: nowTs, durationSeconds: 0 }];
}

/** Toggles pause/resume while flushing wall-clock elapsed ms and recording interruptions. */
export function toggleFocusPause(state: ActiveFocusState, nowTs: number = Date.now()): ActiveFocusState {
  if (state.running) {
    const accumulatedActiveMs = computeActiveElapsedMs(state, nowTs);
    const activeElapsedSec = Math.floor(accumulatedActiveMs / 1000);
    const inOvertime = state.isOvertime || (state.completedSoundPlayed && activeElapsedSec > state.plannedSec) || state.overtimeSec > 0;
    const clampedActiveMs = !inOvertime && activeElapsedSec >= state.plannedSec ? state.plannedSec * 1000 : accumulatedActiveMs;
    const clampedElapsedSec = Math.floor(clampedActiveMs / 1000);
    return {
      ...state,
      running: false,
      accumulatedActiveMs: clampedActiveMs,
      lastResumedAt: null,
      activeElapsedSec: clampedElapsedSec,
      remainingSec: Math.max(0, state.plannedSec - clampedElapsedSec),
      overtimeSec: inOvertime ? Math.max(0, clampedElapsedSec - state.plannedSec) : 0,
      isOvertime: inOvertime,
      lastPauseAt: nowTs
    };
  }
  return {
    ...state,
    running: true,
    lastResumedAt: nowTs,
    lastPauseAt: null,
    interruptions: closeGap(state, nowTs)
  };
}

/** Explicitly transitions a focus block into running Overtime mode (closes open pause if any). */
export function enterOvertime(state: ActiveFocusState, nowTs: number = Date.now()): ActiveFocusState {
  if (state.running && state.isOvertime) return state;
  const accumulatedActiveMs = Math.max(computeActiveElapsedMs(state, nowTs), state.plannedSec * 1000);
  const activeElapsedSec = Math.floor(accumulatedActiveMs / 1000);
  const overtimeSec = Math.max(0, activeElapsedSec - state.plannedSec);
  return {
    ...state,
    running: true,
    isOvertime: true,
    accumulatedActiveMs,
    activeElapsedSec,
    remainingSec: 0,
    overtimeSec,
    completedSoundPlayed: true,
    lastResumedAt: nowTs,
    lastPauseAt: null,
    interruptions: closeGap(state, nowTs)
  };
}

/** Explicitly pauses a running focus timer (used for On Hold / Blocked transitions or reload safety). */
export function pauseActiveFocus(state: ActiveFocusState, nowTs: number = Date.now()): ActiveFocusState {
  return state.running ? toggleFocusPause(state, nowTs) : state;
}

/** Recomputes active focus state from wall-clock elapsed time (immune to browser throttling/sleep). */
export function tickActiveFocus(
  state: ActiveFocusState,
  nowTs: number = Date.now()
): {
  next: ActiveFocusState;
  enteredOvertime: boolean;
  overtimeCheckpoint: boolean;
} {
  if (!state.running) {
    return { next: state, enteredOvertime: false, overtimeCheckpoint: false };
  }
  const elapsedMs = computeActiveElapsedMs(state, nowTs);
  const activeElapsedSec = Math.floor(elapsedMs / 1000);
  const reachedTarget = activeElapsedSec >= state.plannedSec;

  // Pause at 00:00 on first completion so the user must explicitly choose Extend or Continue Overtime
  if (reachedTarget && !state.completedSoundPlayed) {
    return {
      next: {
        ...state,
        running: false,
        accumulatedActiveMs: state.plannedSec * 1000,
        lastResumedAt: null,
        lastPauseAt: null,
        activeElapsedSec: state.plannedSec,
        remainingSec: 0,
        overtimeSec: 0,
        isOvertime: false,
        completedSoundPlayed: true
      },
      enteredOvertime: true,
      overtimeCheckpoint: false
    };
  }

  const isOvertime = reachedTarget;
  const remainingSec = Math.max(0, state.plannedSec - activeElapsedSec);
  const overtimeSec = isOvertime ? Math.max(0, activeElapsedSec - state.plannedSec) : 0;

  const enteredOvertime = false;
  const prevBucket = state.isOvertime ? Math.floor(state.overtimeSec / 900) : 0;
  const nextBucket = isOvertime ? Math.floor(overtimeSec / 900) : 0;
  const overtimeCheckpoint = isOvertime && nextBucket > prevBucket && overtimeSec >= 900;

  return {
    next: {
      ...state,
      activeElapsedSec,
      remainingSec,
      overtimeSec,
      isOvertime,
      completedSoundPlayed: state.completedSoundPlayed || isOvertime
    },
    enteredOvertime,
    overtimeCheckpoint
  };
}

/** Extends the planned target by extraMinutes, returning from Overtime to countdown if needed. */
export function extendActiveFocus(
  state: ActiveFocusState,
  extraMinutes = 15,
  nowTs: number = Date.now()
): ActiveFocusState {
  const safeExtra = Number.isFinite(extraMinutes) ? extraMinutes : 15;
  const addSec = Math.max(1, Math.round(safeExtra)) * 60;
  const currentElapsedSec = Math.floor(computeActiveElapsedMs(state, nowTs) / 1000);
  if (state.isOvertime || currentElapsedSec >= state.plannedSec) {
    const nextPlanned = currentElapsedSec + addSec;
    return {
      ...state,
      activeElapsedSec: currentElapsedSec,
      plannedSec: nextPlanned,
      remainingSec: addSec,
      overtimeSec: 0,
      isOvertime: false,
      completedSoundPlayed: false
    };
  }
  const nextPlanned = state.plannedSec + addSec;
  return {
    ...state,
    activeElapsedSec: currentElapsedSec,
    plannedSec: nextPlanned,
    remainingSec: Math.max(0, nextPlanned - currentElapsedSec)
  };
}

/** Updates planned duration when a task's estimatedMin changes mid-focus (running or paused). */
export function updateActiveFocusDuration(
  state: ActiveFocusState,
  estimatedMin: number,
  loggedMin = 0,
  nowTs: number = Date.now()
): ActiveFocusState {
  const safeEstMin = Math.min(480, Math.max(1, Math.round(Number.isFinite(estimatedMin) ? estimatedMin : 25)));
  const safeLogged = Number.isFinite(loggedMin) ? Math.max(0, loggedMin) : 0;
  const remainingMin = Math.max(1, safeEstMin - Math.min(safeEstMin - 1, safeLogged));
  const nextPlannedSec = remainingMin * 60;
  if (nextPlannedSec === state.plannedSec) return state;

  const totalElapsedMs = computeActiveElapsedMs(state, nowTs);
  const currentElapsedSec = Math.floor(totalElapsedMs / 1000);
  const reachedTarget = currentElapsedSec >= nextPlannedSec;
  const isOvertime = currentElapsedSec > nextPlannedSec;
  const remainingSec = Math.max(0, nextPlannedSec - currentElapsedSec);
  const overtimeSec = isOvertime ? currentElapsedSec - nextPlannedSec : 0;

  if (state.running && reachedTarget && !state.completedSoundPlayed) {
    return {
      ...state,
      running: false,
      accumulatedActiveMs: totalElapsedMs,
      lastResumedAt: null,
      activeElapsedSec: currentElapsedSec,
      plannedSec: nextPlannedSec,
      remainingSec: 0,
      overtimeSec,
      isOvertime,
      completedSoundPlayed: true,
      lastPauseAt: null
    };
  }

  return {
    ...state,
    activeElapsedSec: currentElapsedSec,
    plannedSec: nextPlannedSec,
    remainingSec,
    overtimeSec,
    isOvertime,
    completedSoundPlayed: reachedTarget
  };
}

// Finalisation lives in its own module; re-exported so call sites stay unchanged.
export * from "./focusSessionFinalize.ts";
