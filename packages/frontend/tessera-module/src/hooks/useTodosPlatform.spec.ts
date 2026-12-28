// @vitest-environment happy-dom
// No act(): the order in which React runs state updates is what matters here.
import { createActiveFocus, type ActiveFocusState } from '@tessera/core';
import { createElement, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useTodosPlatform } from './useTodosPlatform';

const MIN = 60_000;
const item = {
  id: 'a',
  workspaceId: 'w',
  estimatedMin: 25,
  loggedMin: 0,
} as Parameters<typeof createActiveFocus>[0];
const noop = () => {};
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

let queue: { action: string; atMs: number }[];
let focusAtComplete: (ActiveFocusState | null)[];
let pressedAt: number | undefined;
let focus: ActiveFocusState | null;
let tick: () => void;
let root: Root;

function Todos() {
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState | null>(() =>
    createActiveFocus(item, Date.now() - 10 * MIN, 'phone')
  );
  const activeFocusRef = useRef(activeFocus);
  activeFocusRef.current = activeFocus;
  focus = activeFocus;
  tick = () =>
    setActiveFocus(f => f && { ...f, remainingSec: f.remainingSec - 1 });
  useTodosPlatform(
    {
      isActive: true,
      zenTarget: null,
      prefs: { view: 'tasks' },
      setPrefs: noop,
      closeDialog: noop,
      setCmdOpen: noop,
      pendingConflicts: [],
      storageHydrated: true,
      setActiveFocus,
      activeFocusRef,
      syncState: { deviceId: 'phone' },
    } as unknown as Parameters<typeof useTodosPlatform>[0],
    {
      stopAllAlarms: noop,
      drainPendingNativeActionsRef: useRef(noop),
      setDismissedCompletionKey: noop,
    } as unknown as Parameters<typeof useTodosPlatform>[1],
    {
      activeFocusItem: item,
      handleCompleteFocus: (at?: number) => {
        pressedAt = at;
        focusAtComplete.push(activeFocusRef.current);
      },
    } as unknown as Parameters<typeof useTodosPlatform>[2],
    { completeFocusTask: noop }
  );
  return null;
}

/** Buttons pressed on the notification, then the app comes back to the front. */
async function reopenAfter(...actions: typeof queue) {
  queue.push(...actions);
  (
    window as unknown as { __tesseraCheckPendingFocusActions: () => void }
  ).__tesseraCheckPendingFocusActions();
  await wait(50);
}

beforeEach(async () => {
  queue = [];
  focusAtComplete = [];
  vi.stubGlobal('TesseraAndroid', {
    consumePendingFocusActionsJson: () => JSON.stringify(queue.splice(0)),
  });
  root = createRoot(document.createElement('div'));
  root.render(createElement(Todos));
  // On a busy computer this takes longer than a fixed wait.
  await vi.waitFor(() =>
    expect(window).toHaveProperty('__tesseraCheckPendingFocusActions')
  );
});
afterEach(async () => {
  root.unmount();
  await wait(10);
  vi.unstubAllGlobals();
});

it.each([0, 1, 3])(
  'completes the focus after %i timer ticks, with the time up to the press',
  async ticks => {
    for (let i = 0; i < ticks; i++) {
      tick();
      await wait(15);
    }
    const atMs = Date.now() - 4 * MIN;
    await reopenAfter({ action: 'complete', atMs });
    expect(focusAtComplete).toHaveLength(1);
    expect(pressedAt).toBe(atMs);
    expect(focusAtComplete[0]?.running).toBe(false);
    const activeMs = focusAtComplete[0]?.accumulatedActiveMs ?? 0;
    expect(Math.round(activeMs / MIN)).toBe(6);
  }
);

it('completes the focus when a tick is still waiting to run', async () => {
  tick();
  await wait(15);
  tick();
  await reopenAfter({ action: 'complete', atMs: Date.now() });
  expect(focusAtComplete).toHaveLength(1);
});

it('pauses without completing', async () => {
  tick();
  await wait(15);
  await reopenAfter({ action: 'toggle_pause', atMs: Date.now() - 4 * MIN });
  expect(focusAtComplete).toHaveLength(0);
  expect(focus?.running).toBe(false);
  expect(Math.round((focus?.accumulatedActiveMs ?? 0) / MIN)).toBe(6);
});
