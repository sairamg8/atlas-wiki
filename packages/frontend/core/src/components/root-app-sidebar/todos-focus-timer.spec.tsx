/**
 * @vitest-environment happy-dom
 */
// oxlint-disable-next-line import-x-js/no-extraneous-dependencies
import { atlasBus } from '@atlas/shared';
// oxlint-disable-next-line import-x-js/no-extraneous-dependencies
import { createActiveFocus, createInitialSnapshot } from '@tessera/core';
import { saveActiveFocus } from '@tessera/module/services/storage';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { useFocusGlance } from './todos-focus-timer';

afterEach(() => vi.useRealTimers());

it('shows the new name of a renamed todo, also while its focus is paused', async () => {
  vi.useFakeTimers();
  const snapshot = createInitialSnapshot(Date.now());
  const todo = snapshot.items[0]!;
  const show = (title: string) =>
    atlasBus.setTesseraState({
      snapshot: { ...snapshot, items: [{ ...todo, title }] },
      activeFocusItemId: todo.id,
    });
  saveActiveFocus({
    ...createActiveFocus(todo, Date.now(), 'pc'),
    running: false,
  });
  show('Before');
  const { result, unmount } = renderHook(() => useFocusGlance());
  expect(result.current?.title).toBe('Before');
  show('After');
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(result.current?.title).toBe('After');
  unmount();
});
