// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';

import type { DriveSyncRunner } from './driveSyncDeps';
import { scheduleSyncRetry, syncRetryDelayMs } from './driveSyncRetry';

let autoSync = true;
vi.mock('@atlas/shared', () => ({
  atlasBus: { isAutoSyncEnabled: () => autoSync },
}));

it('backs off 5 s, 10 s, 20 s, 40 s, then retries every 60 s', () => {
  expect([0, 1, 2, 3, 4, 9].map(syncRetryDelayMs)).toEqual([
    5_000, 10_000, 20_000, 40_000, 60_000, 60_000,
  ]);
});

function makeRunner() {
  const run = vi.fn(async () => {});
  const runner = {
    deps: {
      backoffAttemptRef: { current: 0 },
      retryTimerRef: { current: null as number | null },
    },
    runDriveSyncRef: { current: run },
  } as unknown as DriveSyncRunner;
  return { runner, run };
}

it('never gives up: keeps retrying at the cap while syncs keep failing', () => {
  vi.useFakeTimers();
  autoSync = true;
  const { runner, run } = makeRunner();
  try {
    const waits = [5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000];
    for (const [i, ms] of waits.entries()) {
      scheduleSyncRetry(runner);
      vi.advanceTimersByTime(ms - 1);
      expect(run).toHaveBeenCalledTimes(i);
      vi.advanceTimersByTime(1);
      expect(run).toHaveBeenCalledTimes(i + 1);
      expect(run).toHaveBeenLastCalledWith({
        silent: true,
        uploadIfClean: true,
      });
    }
  } finally {
    vi.useRealTimers();
  }
});

it('replaces a pending retry instead of stacking a second timer', () => {
  vi.useFakeTimers();
  autoSync = true;
  const { runner, run } = makeRunner();
  try {
    scheduleSyncRetry(runner);
    scheduleSyncRetry(runner);
    vi.advanceTimersByTime(120_000);
    expect(run).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

it('skips the retry when auto sync was turned off meanwhile', () => {
  vi.useFakeTimers();
  const { runner, run } = makeRunner();
  try {
    autoSync = true;
    scheduleSyncRetry(runner);
    autoSync = false;
    vi.advanceTimersByTime(5_000);
    expect(run).not.toHaveBeenCalled();
  } finally {
    autoSync = true;
    vi.useRealTimers();
  }
});
