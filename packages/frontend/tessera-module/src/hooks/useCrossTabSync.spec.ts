// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import {
  createActiveFocus,
  createInitialSnapshot,
  pauseActiveFocus,
} from '@tessera/core';
import { beforeEach, expect, it } from 'vitest';

import { readFocusGlance, toggleFocusFromShell } from '../services/focusRemote';
import {
  FOCUS_STORAGE_KEY,
  SNAPSHOT_STORAGE_KEY,
  loadActiveFocus,
} from '../services/storage';
import { TodosProvider, useTodosContext } from './useTodosSync';

beforeEach(() => localStorage.clear());

it('keeps a pause from the sidebar when the window loses focus', async () => {
  const snapshot = createInitialSnapshot(Date.now());
  const focus = createActiveFocus(snapshot.items[0]!, Date.now(), 'laptop');
  localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
  localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(focus));
  // The provider is always mounted; the Todos screen is not.
  const { result, unmount } = renderHook(() => useTodosContext(), {
    wrapper: TodosProvider,
  });
  await act(() => new Promise(resolve => setTimeout(resolve, 300)));
  expect(result.current.activeFocus?.running).toBe(true);

  await act(async () => toggleFocusFromShell());
  expect(result.current.activeFocus?.running).toBe(false);
  await act(async () => window.dispatchEvent(new Event('blur')));
  expect(loadActiveFocus()?.running).toBe(false);

  await act(async () => toggleFocusFromShell());
  await act(async () => window.dispatchEvent(new Event('blur')));
  expect(loadActiveFocus()?.running).toBe(true);
  unmount();
});

it('resuming a held todo from the sidebar puts it in progress', async () => {
  const snapshot = createInitialSnapshot(Date.now());
  const todo = {
    ...snapshot.items[0]!,
    status: 'on_hold' as const,
    estimatedMin: 25,
    loggedMin: 0,
  };
  const focus = createActiveFocus(todo, Date.now() - 60_000, 'laptop');
  localStorage.setItem(
    SNAPSHOT_STORAGE_KEY,
    JSON.stringify({ ...snapshot, items: [todo] })
  );
  localStorage.setItem(
    FOCUS_STORAGE_KEY,
    JSON.stringify(pauseActiveFocus(focus, Date.now()))
  );
  const { result, unmount } = renderHook(() => useTodosContext(), {
    wrapper: TodosProvider,
  });
  await act(() => new Promise(resolve => setTimeout(resolve, 300)));
  await act(async () => toggleFocusFromShell());
  expect(result.current.activeFocus?.running).toBe(true);
  expect(result.current.snapshot.items[0]!.status).toBe('inprogress');

  // A pause leaves the status alone.
  await act(async () => toggleFocusFromShell());
  expect(result.current.activeFocus?.running).toBe(false);
  expect(result.current.snapshot.items[0]!.status).toBe('inprogress');
  unmount();
});

it('the sidebar follows the name of the focused todo, also one that arrives later', async () => {
  const snapshot = createInitialSnapshot(Date.now());
  const [todo, ...rest] = snapshot.items;
  localStorage.setItem(
    SNAPSHOT_STORAGE_KEY,
    JSON.stringify({ ...snapshot, items: rest })
  );
  localStorage.setItem(
    FOCUS_STORAGE_KEY,
    JSON.stringify(createActiveFocus(todo!, Date.now(), 'phone'))
  );
  const { result, unmount } = renderHook(() => useTodosContext(), {
    wrapper: TodosProvider,
  });
  await act(() => new Promise(resolve => setTimeout(resolve, 300)));
  expect(readFocusGlance()?.title).toBeNull();
  for (const title of ['From the phone', 'Renamed']) {
    await act(async () =>
      result.current.setSnapshot(s => ({
        ...s,
        updatedAt: Date.now(),
        items: [...rest, { ...todo!, title }],
      }))
    );
    expect(readFocusGlance()?.title).toBe(title);
  }
  unmount();
});
