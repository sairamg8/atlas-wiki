// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useAppState } from './useAppState';

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false));
afterEach(() => vi.unstubAllGlobals());

const shown = () => new Promise(done => setTimeout(done, 20));

it('a sync result that arrives before React shows an edit does not count it as synced', async () => {
  const { result } = renderHook(() => useAppState());
  const { setSnapshot, setSyncState, snapshotRef, syncStateRef } =
    result.current;
  const synced = syncStateRef.current.localSeq;
  setSnapshot(cur => ({ ...cur, updatedAt: 7 }));
  setSyncState({ ...syncStateRef.current, lastSyncedSeq: synced });
  await shown();

  expect(result.current.snapshot.updatedAt).toBe(7);
  expect(snapshotRef.current).toBe(result.current.snapshot);
  expect(syncStateRef.current.localSeq).toBe(synced + 1);
  expect(result.current.pendingSync).toBe(true);
});
