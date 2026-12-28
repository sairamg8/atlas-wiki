// @vitest-environment happy-dom
// Complete in the focus bar, with the real Todos screen model.
import { act, render, renderHook } from '@testing-library/react';
import {
  createActiveFocus,
  createInitialSnapshot,
  tickActiveFocus,
} from '@tessera/core';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AudioEngine } from '../services/audio';
import {
  FOCUS_STORAGE_KEY,
  SNAPSHOT_STORAGE_KEY,
  loadPreferences,
  savePreferences,
} from '../services/storage';
import type { NativeFocusWindow } from './useNativeFocusFallback';
import { useTodosModel } from './useTodosModel';
import { TodosProvider, useTodosContext } from './useTodosSync';

const MIN = 60_000;
const settle = (ms: number) =>
  act(() => new Promise(resolve => setTimeout(resolve, ms)));
const demo = createInitialSnapshot(Date.now() - 60 * MIN);
const base = {
  ...demo.items[0]!,
  repeat: null,
  dueDate: null,
  estimatedMin: 25,
  loggedMin: 0,
};
const first = { ...base, id: 'a', status: 'inprogress' as const };
const second = { ...base, id: 'b', key: 'TES-2', status: 'todo' as const };

function store(focus: object) {
  localStorage.setItem(
    SNAPSHOT_STORAGE_KEY,
    JSON.stringify({ ...demo, items: [first, second], sessions: [] })
  );
  localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(focus));
}
async function openWithFocus(focus: object) {
  store(focus);
  const view = renderHook(
    () =>
      useTodosModel({ directory: [], dark: false, isActive: true } as never),
    { wrapper: TodosProvider }
  );
  await settle(300);
  return view;
}
const running = () => createActiveFocus(first, Date.now() - 10 * MIN, 'web');

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it('lets the completion tone play when time was not up', async () => {
  const { result, unmount } = await openWithFocus(running());
  const calls: string[] = [];
  vi.spyOn(AudioEngine, 'playCompletionTone').mockImplementation(
    () => void calls.push('play')
  );
  vi.spyOn(AudioEngine, 'stopCompletionAlarm').mockImplementation(
    () => void calls.push('stop')
  );
  await act(async () => result.current.handleCompleteFocus());
  await settle(50);
  expect(result.current.activeFocus).toBeNull();
  expect(calls).toEqual(['play']);
  unmount();
});

it('silences the alarm when time was up', async () => {
  const focus = running();
  const { next } = tickActiveFocus({ ...focus, plannedSec: 600 }, Date.now());
  const { result, unmount } = await openWithFocus(next);
  const stop = vi.spyOn(AudioEngine, 'stopCompletionAlarm');
  await act(async () => result.current.handleCompleteFocus());
  expect(result.current.activeFocus).toBeNull();
  expect(stop).toHaveBeenCalled();
  unmount();
});

type Press = (view: { handleCompleteFocus: () => void }) => void;
it.each<[string, Press]>([
  ['the focus bar', view => view.handleCompleteFocus()],
  [
    'the Android notification',
    () =>
      (window as NativeFocusWindow).__tesseraOnNativeFocusAction?.('complete'),
  ],
])(
  'Complete in %s starts the next task if that is on',
  async (_, press) => {
    for (const autoStartNextTask of [true, false]) {
      savePreferences({
        ...loadPreferences(),
        autoStartNextTask,
        autoStartNextDelaySec: 3,
      });
      const { result, unmount } = await openWithFocus(running());
      await act(async () => press(result.current));
      await settle(3300);
      expect(result.current.activeFocus?.itemId ?? null).toBe(
        autoStartNextTask ? 'b' : null
      );
      unmount();
    }
  },
  15_000
);

it('starts the next task also when the user leaves Todos before that', async () => {
  savePreferences({
    ...loadPreferences(),
    autoStartNextTask: true,
    autoStartNextDelaySec: 3,
  });
  store(running());
  let model!: ReturnType<typeof useTodosModel>;
  let shared!: ReturnType<typeof useTodosContext>;
  const Screen = () => {
    model = useTodosModel({
      directory: [],
      dark: false,
      isActive: true,
    } as never);
    return null;
  };
  const Page = () => {
    shared = useTodosContext();
    return null;
  };
  const app = (todosOpen: boolean) =>
    createElement(
      TodosProvider,
      null,
      createElement(Page),
      todosOpen ? createElement(Screen) : null
    );
  const { rerender, unmount } = render(app(true));
  await settle(300);
  await act(async () => model.handleCompleteFocus());
  rerender(app(false));
  await settle(3300);
  expect(shared.activeFocus?.itemId).toBe('b');
  unmount();
});
