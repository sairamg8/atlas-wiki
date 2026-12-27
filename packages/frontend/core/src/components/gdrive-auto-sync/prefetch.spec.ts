// @vitest-environment happy-dom
import { setGDriveSyncEnabled } from '@affine/core/modules/workspace-engine/impls/gdrive-config';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type Activity, syncWorkspaces } from './prefetch';

const MINUTE = 60_000;
const docs$ = new BehaviorSubject({ synced: false, syncing: 3 });

/** A workspace that is synced once no document is left. */
const service = {
  list: { workspaces$: { value: [{ id: 'ws', flavour: 'local' }] } },
  getProfile: () => ({ name$: { value: 'Notes' } }),
  open: () => ({
    dispose: () => {},
    workspace: {
      id: 'ws',
      name$: { value: 'Notes' },
      engine: {
        doc: {
          state$: docs$,
          waitForSynced: (_: unknown, signal: AbortSignal) =>
            new Promise<void>((resolve, reject) => {
              signal.addEventListener('abort', () => reject(signal.reason));
              docs$.subscribe(state => state.synced && resolve());
            }),
        },
        blob: {
          state$: new BehaviorSubject({
            uploading: 0,
            downloading: 0,
            error: 0,
          }),
          fullDownload: async () => {},
        },
      },
    },
  }),
};

function run() {
  const last: { current?: Activity } = {};
  const done = syncWorkspaces(
    service as never,
    null,
    new AbortController().signal,
    (_, activity) => (last.current = activity),
    false
  );
  return { done, last };
}

beforeEach(() => {
  // Only the desktop and the Android app remember which workspaces sync.
  vi.stubGlobal('BUILD_CONFIG', { ...BUILD_CONFIG, isAndroid: true });
  vi.useFakeTimers();
  setGDriveSyncEnabled('ws', true);
  docs$.next({ synced: false, syncing: 3 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('a sync that moves on may take longer than three minutes', async () => {
  const { done, last } = run();
  for (const left of [2, 1, 0]) {
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    docs$.next({ synced: left === 0, syncing: left });
  }
  await done;
  expect(last.current).toMatchObject({ state: 'done' });
});

it('a sync that only goes back and forth ends', async () => {
  const { done, last } = run();
  for (const left of [4, 3, 4]) {
    await vi.advanceTimersByTimeAsync(MINUTE);
    docs$.next({ synced: false, syncing: left });
  }
  await done;
  expect(last.current).toMatchObject({
    state: 'error',
    detail: 'Sync timed out. Local changes are saved.',
  });
});
