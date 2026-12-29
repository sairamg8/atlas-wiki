// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useDriveSyncEffects } from './useDriveSyncEffects';

vi.mock('@atlas/shared', () => ({
  atlasBus: {
    isAutoSyncEnabled: () => true,
    isOffline: () => false,
    on: () => () => {},
  },
  atlasSyncCoordinator: {
    getTelemetry: () => ({ reachability: { online: true } }),
    subscribe: () => () => {},
  },
}));

it('uses one foreground poll, checks on opening Todos and pauses for conflicts', () => {
  vi.useFakeTimers();
  const syncState = {
    deviceId: 'phone',
    localSeq: 2,
    lastSyncedSeq: 2,
    lastSyncedFileId: 'file',
    lastSyncedRevId: 'rev',
    baseSnapshot: null,
  };
  const runDriveSync = vi.fn(async () => {});
  const options = {
    syncState,
    pendingSync: false,
    driveConnected: true,
    hasPendingDeviceAuth: false,
    isOnline: true,
    setIsOnline: vi.fn(),
    setActiveFocus: vi.fn(),
    driveConnectedRef: { current: true },
    syncStateRef: { current: syncState },
    backoffAttemptRef: { current: 0 },
    lastPullAtRef: { current: Date.now() },
    retryTimerRef: { current: null },
    runDriveSync,
  };
  const { rerender, unmount } = renderHook(
    ({ fastPoll, hasPendingConflicts }) =>
      useDriveSyncEffects({ ...options, fastPoll, hasPendingConflicts }),
    { initialProps: { fastPoll: false, hasPendingConflicts: false } }
  );
  try {
    vi.advanceTimersByTime(6000);
    expect(runDriveSync).not.toHaveBeenCalled();
    rerender({ fastPoll: true, hasPendingConflicts: false });
    expect(runDriveSync).toHaveBeenCalledWith({
      silent: true,
      metadataOnlyCheck: true,
      uploadIfClean: false,
    });
    vi.advanceTimersByTime(15000);
    expect(runDriveSync).toHaveBeenCalledTimes(4);
    rerender({ fastPoll: false, hasPendingConflicts: false });
    vi.advanceTimersByTime(15000);
    expect(runDriveSync).toHaveBeenCalledTimes(5);
    rerender({ fastPoll: true, hasPendingConflicts: true });
    vi.advanceTimersByTime(30000);
    expect(runDriveSync).toHaveBeenCalledTimes(5);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});

it('checks every 2 seconds while todos change, and calms down after 2 minutes', () => {
  vi.useFakeTimers();
  const runDriveSync = vi.fn(async () => {});
  const refs = {
    driveConnectedRef: { current: true },
    syncStateRef: { current: { localSeq: 1, lastSyncedSeq: 1 } },
    lastPullAtRef: { current: Date.now() },
    retryTimerRef: { current: null },
    backoffAttemptRef: { current: 0 },
    setActiveFocus: vi.fn(),
    setIsOnline: vi.fn(),
  };
  const { rerender, unmount } = renderHook(
    ({ rev }) =>
      useDriveSyncEffects({
        ...refs,
        syncState: { localSeq: 1, lastSyncedSeq: 1, lastSyncedRevId: rev },
        fastPoll: true,
        pendingSync: false,
        driveConnected: true,
        hasPendingDeviceAuth: false,
        hasPendingConflicts: false,
        isOnline: true,
        runDriveSync,
      } as unknown as Parameters<typeof useDriveSyncEffects>[0]),
    { initialProps: { rev: 'one' } }
  );
  try {
    vi.advanceTimersByTime(10_000);
    expect(runDriveSync).toHaveBeenCalledTimes(2);
    // The other device wrote something.
    rerender({ rev: 'two' });
    vi.advanceTimersByTime(5_000);
    runDriveSync.mockClear();
    vi.advanceTimersByTime(20_000);
    expect(runDriveSync).toHaveBeenCalledTimes(10);
    vi.advanceTimersByTime(120_000);
    runDriveSync.mockClear();
    vi.advanceTimersByTime(20_000);
    expect(runDriveSync).toHaveBeenCalledTimes(4);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});

it.each([
  { device: 'desktop', android: false, checks: 10 },
  { device: 'phone', android: true, checks: 0 },
])(
  'a hidden $device checks $checks times in 10 minutes',
  ({ android, checks }) => {
    vi.useFakeTimers();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    vi.stubGlobal('TesseraAndroid', android ? {} : undefined);
    const syncState = { localSeq: 2, lastSyncedSeq: 2 };
    const lastPullAtRef = { current: Date.now() };
    const runDriveSync = vi.fn(async () => {
      lastPullAtRef.current = Date.now();
    });
    const { unmount } = renderHook(() =>
      useDriveSyncEffects({
        syncState,
        pendingSync: false,
        driveConnected: true,
        hasPendingDeviceAuth: false,
        hasPendingConflicts: false,
        isOnline: true,
        setIsOnline: vi.fn(),
        setActiveFocus: vi.fn(),
        driveConnectedRef: { current: true },
        syncStateRef: { current: syncState },
        backoffAttemptRef: { current: 0 },
        lastPullAtRef,
        retryTimerRef: { current: null },
        runDriveSync,
      } as unknown as Parameters<typeof useDriveSyncEffects>[0])
    );
    try {
      vi.advanceTimersByTime(600_000);
      expect(runDriveSync).toHaveBeenCalledTimes(checks);
    } finally {
      unmount();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  }
);

it('retries a failed sync at once when the OS reports the network is back', () => {
  vi.useFakeTimers();
  const syncState = {
    deviceId: 'desk',
    localSeq: 5,
    lastSyncedSeq: 3,
    lastSyncedFileId: 'file',
    lastSyncedRevId: 'rev',
    baseSnapshot: null,
  };
  const runDriveSync = vi.fn(async () => {});
  const backoffAttemptRef = { current: 4 };
  const retryTimerRef: { current: number | null } = { current: null };
  const { unmount } = renderHook(() =>
    useDriveSyncEffects({
      syncState,
      pendingSync: false,
      driveConnected: true,
      hasPendingDeviceAuth: false,
      hasPendingConflicts: false,
      isOnline: true,
      setIsOnline: vi.fn(),
      setActiveFocus: vi.fn(),
      driveConnectedRef: { current: true },
      syncStateRef: { current: syncState },
      backoffAttemptRef,
      lastPullAtRef: { current: Date.now() },
      retryTimerRef,
      runDriveSync,
    })
  );
  try {
    // No failed sync waiting: an `online` event alone does not sync.
    window.dispatchEvent(new Event('online'));
    expect(runDriveSync).not.toHaveBeenCalled();

    for (const eventName of ['online', 'atlasnetworkonline']) {
      runDriveSync.mockClear();
      const backoffTimer = vi.fn();
      retryTimerRef.current = window.setTimeout(backoffTimer, 60_000);
      backoffAttemptRef.current = 4;
      window.dispatchEvent(new Event(eventName));
      expect(runDriveSync).toHaveBeenCalledWith({
        silent: true,
        metadataOnlyCheck: true,
        uploadIfClean: true,
      });
      expect(retryTimerRef.current).toBeNull();
      expect(backoffAttemptRef.current).toBe(0);
      vi.advanceTimersByTime(60_000);
      expect(backoffTimer).not.toHaveBeenCalled();
    }
  } finally {
    unmount();
    vi.useRealTimers();
  }
});
