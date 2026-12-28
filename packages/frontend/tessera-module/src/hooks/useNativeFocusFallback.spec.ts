// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import {
  createActiveFocus,
  createInitialSnapshot,
  toLocalIsoDate,
} from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  FOCUS_STORAGE_KEY,
  SNAPSHOT_STORAGE_KEY,
  SYNC_STATE_STORAGE_KEY,
  loadActiveFocus,
  loadPreferences,
  savePreferences,
} from '../services/storage';
import type { NativeFocusWindow } from './useNativeFocusFallback';
import { TodosProvider, useTodosContext } from './useTodosSync';

const win = window as unknown as NativeFocusWindow;
const MIN = 60_000;
const demo = createInitialSnapshot(Date.now());
const todo = {
  ...demo.items[0]!,
  status: 'inprogress' as const,
  estimatedMin: 25,
  loggedMin: 0,
};
const snapshot = { ...demo, items: [todo], sessions: [] };
let queue: { action: string; atMs: number }[];
const updateFocusNotification = vi.fn(() => true);
const clearFocusNotification = vi.fn();

const wait = (ms: number) => act(() => new Promise(r => setTimeout(r, ms)));

/** The app on a wiki page: the provider is mounted, the Todos screen is not. */
async function openWikiPage() {
  const view = renderHook(() => useTodosContext(), { wrapper: TodosProvider });
  await wait(300);
  return view;
}

beforeEach(() => {
  queue = [];
  vi.clearAllMocks();
  vi.stubGlobal('TesseraAndroid', {
    updateFocusNotification,
    clearFocusNotification,
    consumePendingFocusActionsJson: () => JSON.stringify(queue.splice(0)),
  });
  localStorage.clear();
  const focus = createActiveFocus(todo, Date.now() - 10 * MIN, 'phone');
  localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
  localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(focus));
  localStorage.setItem(
    SYNC_STATE_STORAGE_KEY,
    JSON.stringify({ deviceId: 'phone', localSeq: 1, lastSyncedSeq: 1 })
  );
});
afterEach(() => vi.unstubAllGlobals());

it('pauses and resumes from the notification on another page', async () => {
  const { result, unmount } = await openWikiPage();
  await act(async () => win.__tesseraOnNativeFocusAction!('toggle_pause'));
  expect(result.current.activeFocus?.running).toBe(false);
  expect(loadActiveFocus()?.running).toBe(false);
  expect(updateFocusNotification.mock.lastCall?.at(0)).toBe(false);

  await act(async () => win.__tesseraOnNativeFocusAction!('toggle_pause'));
  expect(result.current.activeFocus?.running).toBe(true);
  expect(updateFocusNotification.mock.lastCall?.at(0)).toBe(true);
  unmount();
  expect(win.__tesseraOnNativeFocusAction).toBeUndefined();
});

it('completes the todo and logs the time', async () => {
  const { result, unmount } = await openWikiPage();
  await act(async () => win.__tesseraOnNativeFocusAction!('complete'));
  const { items, sessions } = result.current.snapshot;
  expect(items.find(it => it.id === todo.id)?.status).toBe('done');
  expect(sessions[0]).toMatchObject({ itemId: todo.id, actualMinutes: 10 });
  expect(result.current.activeFocus).toBeNull();
  expect(clearFocusNotification).toHaveBeenCalled();
  unmount();
});

it.each([
  ['a press now', true, 'b'],
  ['a press now, with the setting off', false, null],
  ['a press from before the app was opened', true, null],
])('starts the next task after %s: %s', async (name, autoStart, next) => {
  savePreferences({
    ...loadPreferences(),
    autoStartNextTask: autoStart,
    autoStartNextDelaySec: 3,
  });
  const second = { ...todo, id: 'b', key: 'TES-2', status: 'todo' };
  localStorage.setItem(
    SNAPSHOT_STORAGE_KEY,
    JSON.stringify({ ...snapshot, items: [todo, second] })
  );
  const { result, unmount } = await openWikiPage();
  if (name.includes('before')) {
    queue.push({ action: 'complete', atMs: Date.now() });
    await act(async () => win.__tesseraCheckPendingFocusActions!());
  } else await act(async () => win.__tesseraOnNativeFocusAction!('complete'));
  expect(result.current.activeFocus).toBeNull();
  await wait(3300);
  expect(result.current.activeFocus?.itemId ?? null).toBe(next);
  if (next) {
    const started = result.current.snapshot.items.find(it => it.id === next);
    expect(started?.status).toBe('inprogress');
    expect(updateFocusNotification.mock.lastCall?.at(0)).toBe(true);
  }
  unmount();
});

it('takes a press from the background before the one made now', async () => {
  const { result, unmount } = await openWikiPage();
  queue.push({ action: 'toggle_pause', atMs: Date.now() - MIN });
  // Paused a minute ago, so this press resumes.
  await act(async () => win.__tesseraOnNativeFocusAction!('toggle_pause'));
  expect(result.current.activeFocus?.running).toBe(true);
  expect(result.current.activeFocus?.interruptions).toHaveLength(1);
  queue.push({ action: 'toggle_pause', atMs: Date.now() });
  await act(async () => win.__tesseraCheckPendingFocusActions!());
  expect(result.current.activeFocus?.running).toBe(false);
  unmount();
});

it('puts a held todo in progress when it is resumed', async () => {
  const held = snapshot.items.map(it =>
    it.id === todo.id ? { ...it, status: 'on_hold' } : it
  );
  localStorage.setItem(
    SNAPSHOT_STORAGE_KEY,
    JSON.stringify({ ...snapshot, items: held })
  );
  const { result, unmount } = await openWikiPage();
  const status = () =>
    result.current.snapshot.items.find(it => it.id === todo.id)?.status;
  await act(async () => win.__tesseraOnNativeFocusAction!('toggle_pause'));
  expect(status()).toBe('on_hold');
  await act(async () => win.__tesseraOnNativeFocusAction!('toggle_pause'));
  expect(status()).toBe('inprogress');
  unmount();
});

it('a repeating todo completed last night is still open today', async () => {
  const day = (ago: number) => {
    const d = new Date();
    d.setDate(d.getDate() - ago);
    return d;
  };
  const pressedAt = day(1).setHours(23, 50, 0, 0);
  const daily = {
    ...todo,
    repeat: 'daily',
    dueDate: toLocalIsoDate(pressedAt),
  };
  localStorage.setItem(
    SNAPSHOT_STORAGE_KEY,
    JSON.stringify({ ...snapshot, items: [daily] })
  );
  const focus = createActiveFocus(todo, pressedAt - 10 * MIN, 'phone');
  localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(focus));
  queue.push({ action: 'complete', atMs: pressedAt });
  const { result, unmount } = await openWikiPage();
  const { items, sessions } = result.current.snapshot;
  expect(items.find(it => it.id === todo.id)).toMatchObject({
    status: 'todo',
    dueDate: toLocalIsoDate(day(0).getTime()),
  });
  expect(sessions[0]).toMatchObject({ actualMinutes: 10, endTime: pressedAt });
  unmount();
});
