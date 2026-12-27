// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DEFAULT_TONES } from './useAppState';
import { BREAK_STORAGE_KEY } from './breakTimerStorage';
import { useBreakTimer } from './useBreakTimer';

const alarms = vi.hoisted(() => vi.fn());
vi.mock('../services/storage', async original => ({
  ...(await original<object>()),
  hasDesktopAlarmBridge: () => true,
  syncDesktopBreakAlarm: alarms,
}));

const quiet = { ...DEFAULT_TONES, alarmVolume: 0 };
const openTab = () =>
  renderHook(({ tones }) => useBreakTimer(null, tones, () => {}), {
    initialProps: { tones: quiet },
  });
const stored = () =>
  JSON.parse(localStorage.getItem(BREAK_STORAGE_KEY) ?? 'null');
/** The event a browser sends to the other tabs. */
const tellTabs = () =>
  act(async () => {
    window.dispatchEvent(
      Object.assign(new Event('storage'), { key: BREAK_STORAGE_KEY })
    );
  });
const seconds = (n: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(n * 1000);
  });

beforeEach(() => {
  localStorage.clear();
  alarms.mockClear();
  vi.useFakeTimers({ now: new Date(2026, 11, 24, 12) });
});
afterEach(() => vi.useRealTimers());

it('a pause, resume and end in one tab reach the other one and stay', async () => {
  const a = openTab();
  const b = openTab();
  await act(async () => a.result.current.startBreak(5));
  await tellTabs();
  await seconds(10);
  expect(b.result.current.activeBreak?.remainingSec).toBe(290);

  await act(async () => a.result.current.toggleBreak());
  await tellTabs();
  await seconds(5);
  expect(b.result.current.activeBreak).toMatchObject({
    running: false,
    remainingSec: 290,
  });

  await act(async () => b.result.current.toggleBreak());
  await tellTabs();
  await seconds(5);
  expect(a.result.current.activeBreak).toMatchObject({
    running: true,
    remainingSec: 285,
  });

  // The other tab ticks once more before it hears of the end.
  await act(async () => a.result.current.dismissBreak());
  await seconds(1);
  expect(stored()).toBeNull();
  await tellTabs();
  await seconds(3);
  expect([a, b].map(tab => tab.result.current.activeBreak)).toEqual([
    null,
    null,
  ]);
  expect(stored()).toBeNull();
  a.unmount();
  b.unmount();
});

it('a tab opened later continues the break at the right second', async () => {
  const a = openTab();
  await act(async () => a.result.current.startBreak(5));
  await seconds(100);
  a.unmount();
  await seconds(20);
  const again = openTab();
  expect(again.result.current.activeBreak?.remainingSec).toBe(180);
  await seconds(180);
  expect(again.result.current.activeBreak?.completed).toBe(true);
  expect(stored()?.completed).toBe(true);
  again.unmount();
});

it('only a tab that set the desktop alarm cancels it', async () => {
  const a = openTab();
  const b = openTab();
  expect(alarms).not.toHaveBeenCalled();
  await act(async () => a.result.current.startBreak(5));
  expect(alarms).toHaveBeenCalledTimes(1);
  // Opened or changed without knowing the break.
  b.rerender({ tones: { ...quiet, preset: 'bell' } });
  expect(alarms).toHaveBeenCalledTimes(1);
  await act(async () => a.result.current.dismissBreak());
  expect(alarms).toHaveBeenLastCalledWith(null);
  a.unmount();
  b.unmount();
});
