// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { useLocalDayKey } from './useLocalDayKey';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T23:00') });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('the day changes at midnight', () => {
  const { result } = renderHook(() => useLocalDayKey());
  expect(result.current).toBe('2026-12-24');
  act(() => void vi.advanceTimersByTime(61 * 60_000));
  expect(result.current).toBe('2026-12-25');
});

test('the day changes within a minute after a night in suspend', () => {
  const { result } = renderHook(() => useLocalDayKey());
  // The clock goes on in suspend, timers do not, and nothing gets the focus.
  vi.setSystemTime(new Date('2026-12-25T07:00'));
  act(() => void vi.advanceTimersByTime(60_000));
  expect(result.current).toBe('2026-12-25');
});
