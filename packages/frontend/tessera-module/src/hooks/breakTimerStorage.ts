import type { ActiveBreakState } from '@tessera/core';
import { tickBreakTimer } from '@tessera/core';

/** The active break as saved in localStorage (used by useBreakTimer). */

export const BREAK_STORAGE_KEY = 'tessera_active_break_v1';

export function loadPersistedBreak(): ActiveBreakState | null {
  try {
    const raw = window.localStorage.getItem(BREAK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveBreakState>;
    if (
      !parsed ||
      typeof parsed.plannedSec !== 'number' ||
      typeof parsed.remainingSec !== 'number'
    ) {
      return null;
    }
    const restored: ActiveBreakState = {
      plannedSec: Math.max(60, Math.round(parsed.plannedSec)),
      remainingSec: Math.max(0, Math.round(parsed.remainingSec)),
      accumulatedMs:
        typeof parsed.accumulatedMs === 'number'
          ? Math.max(0, parsed.accumulatedMs)
          : 0,
      lastResumedAt:
        typeof parsed.lastResumedAt === 'number' ? parsed.lastResumedAt : null,
      running: Boolean(parsed.running),
      completed: Boolean(parsed.completed),
      label:
        typeof parsed.label === 'string' && parsed.label
          ? parsed.label
          : 'Recharge Break',
    };
    const now = Date.now();
    if (restored.running && restored.lastResumedAt) {
      const remainingMs = Math.max(
        0,
        restored.plannedSec * 1000 - restored.accumulatedMs
      );
      const expectedEndMs = restored.lastResumedAt + remainingMs;
      if (now - expectedEndMs > 5 * 60_000) return null;
    }
    return restored.running ? tickBreakTimer(restored, now).next : restored;
  } catch {
    return null;
  }
}
