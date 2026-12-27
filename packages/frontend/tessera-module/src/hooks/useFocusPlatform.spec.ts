// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react';
import {
  type ActiveFocusState,
  createActiveFocus,
  type TesseraItem,
  type TesseraSnapshot,
  type ToneSettings,
} from '@tessera/core';
import { afterEach, expect, it, vi } from 'vitest';

const notification = vi.hoisted(() => vi.fn(async (_focus: unknown) => true));
vi.mock('../services/storage', async original => ({
  ...(await original<object>()),
  isAndroidNative: () => true,
  syncAndroidFocusNotification: notification,
}));
vi.mock('./androidFocusPermissions', () => ({
  promptAndroidFocusPermissions: vi.fn(),
}));

import { DEFAULT_TONES } from './useAppState';
import { useFocusPlatform } from './useFocusPlatform';

afterEach(cleanup);

const item = { id: 'a', title: 'Write report' } as TesseraItem;
const snapshot = { items: [item], sessions: [] } as unknown as TesseraSnapshot;
const noop = () => {};

it('does not stop a tone preview while the volume changes', () => {
  const { rerender } = renderHook(
    ({
      focus,
      tones,
    }: {
      focus: ActiveFocusState | null;
      tones: ToneSettings;
    }) =>
      useFocusPlatform(snapshot, focus, noop, noop, tones, noop, true, 'phone'),
    {
      initialProps: {
        focus: null as ActiveFocusState | null,
        tones: DEFAULT_TONES,
      },
    }
  );
  // Once at the start: a notification from the last run may still be there.
  expect(notification).toHaveBeenCalledTimes(1);
  for (const alarmVolume of [40, 50, 60])
    rerender({ focus: null, tones: { ...DEFAULT_TONES, alarmVolume } });
  expect(notification).toHaveBeenCalledTimes(1);

  // A focus and its end still reach Android.
  const focus = createActiveFocus(item, Date.now(), 'phone');
  rerender({ focus, tones: DEFAULT_TONES });
  expect(notification).toHaveBeenLastCalledWith(
    focus,
    'Write report',
    ...Array(4).fill(expect.anything())
  );
  rerender({ focus: null, tones: DEFAULT_TONES });
  expect(notification).toHaveBeenCalledTimes(3);
  expect(notification.mock.lastCall?.[0]).toBeNull();
});
