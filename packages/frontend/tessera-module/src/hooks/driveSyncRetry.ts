import { atlasBus } from '@atlas/shared';
import type { DriveSyncRunner } from './driveSyncDeps';

/** Longest wait between automatic retries while the network looks up. */
export const SYNC_RETRY_MAX_MS = 60_000;

/** 5 s, 10 s, 20 s, 40 s, then every 60 s until a sync succeeds. */
export function syncRetryDelayMs(attempt: number) {
  return Math.min(SYNC_RETRY_MAX_MS, 5000 * Math.pow(2, Math.max(0, attempt)));
}

/**
 * Retry a failed or raced sync silently after an exponential backoff
 * (syncRetryDelayMs), if auto sync is still on by then. Retries never give
 * up while the failure is retryable; going offline clears the timer and the
 * return of the network syncs at once (useDriveSyncEffects).
 */
export function scheduleSyncRetry(runner: DriveSyncRunner) {
  const { backoffAttemptRef, retryTimerRef } = runner.deps;
  if (retryTimerRef.current !== null)
    window.clearTimeout(retryTimerRef.current);
  const delayMs = syncRetryDelayMs(backoffAttemptRef.current);
  backoffAttemptRef.current = Math.min(4, backoffAttemptRef.current + 1);
  retryTimerRef.current = window.setTimeout(() => {
    retryTimerRef.current = null;
    if (atlasBus.isAutoSyncEnabled()) {
      void runner.runDriveSyncRef.current({
        silent: true,
        uploadIfClean: true,
      });
    }
  }, delayMs);
}
