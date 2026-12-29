// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { createInitialSnapshot } from '@tessera/core';
import { expect, it, vi } from 'vitest';

import { syncWithGoogleDrive } from '../services/storage';
import { DEFAULT_TONES, useAppState } from './useAppState';
import { type DriveSyncDependencies, useDriveSync } from './useDriveSync';

vi.mock('../services/driveSync.ts', () => ({ syncWithGoogleDrive: vi.fn() }));

function renderSync(overrides?: Partial<DriveSyncDependencies>) {
  return renderHook(() => {
    const state = useAppState();
    const sync = useDriveSync({
      ...state,
      driveConnectedRef: { current: true },
      drivePolicyRef: { current: 'auto' },
      isOnlineRef: { current: true },
      lastSeenFocusSigRef: { current: 'none' },
      toneSettings: DEFAULT_TONES,
      allocateNextKeyNum: (_, next) => next,
      ...overrides,
    });
    return { ...state, ...sync };
  });
}

it('keeps an undo during upload and merges a simultaneous phone edit', async () => {
  const initial = createInitialSnapshot(1000);
  const task = initial.items[0]!;
  const base = { ...initial, items: [task] };
  const upload = vi.mocked(syncWithGoogleDrive);
  const { result, unmount } = renderSync();
  try {
    act(() => {
      result.current.oauthTokenRef.current = {
        accessToken: 'test',
        expiresAt: Date.now() + 600_000,
      };
      result.current.setSyncState(state => ({
        ...state,
        baseSnapshot: base,
        localSeq: 1,
        lastSyncedSeq: 0,
      }));
      result.current.setRawSnapshot({
        ...base,
        items: [{ ...task, title: 'Temporary', updatedAt: 2000 }],
      });
    });
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    upload.mockImplementation(async ({ local }) => {
      if (upload.mock.calls.length === 1) {
        started.resolve();
        await finish.promise;
      }
      const merged = {
        ...local,
        items: [{ ...local.items[0]!, body: 'From phone' }],
      };
      return {
        status: 'synced',
        remoteSnapshot: merged,
        merged,
        uploaded: true,
        conflicts: [],
        remoteRevId: 'rev',
        remoteFileId: 'file',
        stats: { cloudToLocal: 1, localToCloud: 1, autoResolved: 0 },
      };
    });
    let transfer: ReturnType<typeof result.current.runDriveSync>;
    await act(async () => {
      transfer = result.current.runDriveSync({ silent: true });
      await started.promise;
    });
    act(() => {
      result.current.setSnapshot({
        ...base,
        items: [{ ...task, updatedAt: 3000 }],
      });
    });
    await act(async () => {
      finish.resolve();
      expect((await transfer).ok).toBe(true);
    });
    expect(upload).toHaveBeenCalledTimes(2);
    const expected = { title: task.title, body: 'From phone' };
    expect(upload.mock.calls[1]?.[0].local.items[0]).toMatchObject(expected);
    expect(result.current.snapshot.items[0]).toMatchObject(expected);
    expect(result.current.pendingSync).toBe(false);
  } finally {
    unmount();
  }
});

it('says that it syncs until a large attachment is through, then tells Drive', async () => {
  const { result, unmount } = renderSync();
  const film = Promise.withResolvers<void>();
  const upload = vi.mocked(syncWithGoogleDrive);
  upload.mockClear();
  let transfer: Promise<void> | null = film.promise;
  upload.mockImplementation(async ({ local }) => ({
    status: 'synced',
    remoteSnapshot: local,
    merged: local,
    uploaded: false,
    conflicts: [],
    remoteRevId: 'rev',
    remoteFileId: 'file',
    stats: { cloudToLocal: 0, localToCloud: 0, autoResolved: 0 },
    transfer,
  }));
  try {
    act(() => {
      result.current.oauthTokenRef.current = {
        accessToken: 'test',
        expiresAt: Date.now() + 600_000,
      };
    });
    await act(() => result.current.runDriveSync({ silent: true }));
    await act(() => result.current.runDriveSync({ silent: true }));
    expect(result.current.syncing).toBe(true);
    transfer = null;
    await act(async () => film.resolve());
    await vi.waitFor(() => expect(result.current.syncing).toBe(false));
    expect(upload).toHaveBeenCalledTimes(3);
  } finally {
    unmount();
  }
});

it('shows why an attachment is missing while the todos are synced', async () => {
  const setLastSyncError = vi.fn();
  const showToast = vi.fn();
  const { result, unmount } = renderSync({ setLastSyncError, showToast });
  const error = 'v.mp4: Request timed out';
  let attachmentError: string | null = error;
  const upload = vi.mocked(syncWithGoogleDrive);
  upload.mockImplementation(async ({ local }) => ({
    status: 'synced',
    remoteSnapshot: local,
    merged: local,
    uploaded: false,
    conflicts: [],
    remoteRevId: 'rev',
    remoteFileId: 'file',
    stats: { cloudToLocal: 0, localToCloud: 0, autoResolved: 0 },
    attachmentError,
  }));
  try {
    act(() => {
      result.current.oauthTokenRef.current = {
        accessToken: 'test',
        expiresAt: Date.now() + 600_000,
      };
    });
    await act(() => result.current.runDriveSync({ silent: true }));
    expect(upload.mock.lastCall![0].retryAttachments).toBe(false);
    expect(result.current.syncError).toBe(true);
    expect(setLastSyncError).toHaveBeenLastCalledWith(error);
    expect(showToast).not.toHaveBeenCalled();

    await act(() => result.current.handleSyncNow());
    expect(upload.mock.lastCall![0].retryAttachments).toBe(true);
    expect(showToast).toHaveBeenLastCalledWith(error);

    attachmentError = null;
    await act(() => result.current.runDriveSync({ silent: true }));
    expect(result.current.syncError).toBe(false);
    expect(setLastSyncError).toHaveBeenLastCalledWith(null);
  } finally {
    unmount();
  }
});
