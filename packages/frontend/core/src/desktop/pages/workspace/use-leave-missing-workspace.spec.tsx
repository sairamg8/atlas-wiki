// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const helper = vi.hoisted(() => ({ jumpToIndex: vi.fn() }));
vi.mock('@affine/core/components/hooks/use-navigate-helper', () => ({
  RouteLogic: { REPLACE: 'replace' },
  useNavigateHelper: () => helper,
}));

import { useLeaveMissingWorkspace } from './use-leave-missing-workspace';

const missing = {
  id: 'saved' as string | undefined,
  listed: false,
  listLoading: false,
  localOnly: true,
};
const open = (state: Partial<typeof missing> = {}) =>
  renderHook(useLeaveMissingWorkspace, {
    initialProps: { ...missing, ...state },
  });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('goes to the index page when the saved workspace stays missing', () => {
  open();
  expect(helper.jumpToIndex).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(helper.jumpToIndex).toHaveBeenCalledExactlyOnceWith('replace');
});

it('stays when the workspace reaches the list a moment later', () => {
  const { rerender } = open({ id: 'just-created' });
  vi.advanceTimersByTime(500);
  rerender({ ...missing, id: 'just-created', listed: true });
  vi.runAllTimers();
  expect(helper.jumpToIndex).not.toHaveBeenCalled();
});

it('gives the next workspace its own time to appear', () => {
  const { rerender } = open({ id: 'gone' });
  vi.advanceTimersByTime(900);
  rerender({ ...missing, id: 'just-created' });
  vi.advanceTimersByTime(900);
  expect(helper.jumpToIndex).not.toHaveBeenCalled();
});

it.each([
  ['the workspace is on this device', { listed: true }],
  ['the list is still loading', { listLoading: true }],
  ['the link names a server', { localOnly: false }],
  ['the address has no workspace', { id: undefined }],
])('stays when %s', (_, state) => {
  open(state);
  vi.advanceTimersByTime(60_000);
  expect(helper.jumpToIndex).not.toHaveBeenCalled();
});

it('does nothing once the page is closed', () => {
  open().unmount();
  vi.runAllTimers();
  expect(helper.jumpToIndex).not.toHaveBeenCalled();
});
