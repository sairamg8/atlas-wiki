// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const notify = vi.hoisted(() => Object.assign(vi.fn(), { dismiss: vi.fn() }));
const openConfirmModal = vi.hoisted(() => vi.fn());
vi.mock('@affine/component', () => ({
  notify,
  useConfirmModal: () => ({ openConfirmModal }),
}));

import { useAskInstall } from './ask-install';
import { useGoBack } from './go-back';

const FEED = 'https://example.com/latest/download/latest.json';
const api = { earlier: vi.fn(), goBack: vi.fn() };
const start = () => renderHook(() => useGoBack(api, FEED)).result;
const yes = () =>
  act(async () => openConfirmModal.mock.lastCall?.[0].onConfirm());

beforeEach(() => {
  vi.stubGlobal('BUILD_CONFIG', { appVersion: '1.2.0' });
  localStorage.clear();
  api.earlier.mockResolvedValue({ version: '1.1.0', bytes: 5 });
  api.goBack.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('goes back only after a yes, to the version it named', async () => {
  const back = start();
  await act(() => back.current.goBack());
  expect(openConfirmModal.mock.lastCall?.[0].title).toBe(
    'Go back to Atlas Wiki 1.1.0?'
  );
  expect(api.goBack).not.toHaveBeenCalled();
  await yes();
  expect(api.goBack).toHaveBeenCalledWith({ feed: FEED, version: '1.1.0' });
});

it('is not asked by the earlier version to come back, only to a newer one', async () => {
  const back = start();
  await act(() => back.current.goBack());
  await yes();
  const { rerender } = renderHook(
    ({ version }) => useAskInstall(version, () => {}),
    { initialProps: { version: '1.2.0' } }
  );
  expect(notify).not.toHaveBeenCalled();
  rerender({ version: '1.3.0' });
  expect(notify).toHaveBeenCalledOnce();
});

it('says so when there is no earlier version', async () => {
  api.earlier.mockResolvedValue(undefined);
  const back = start();
  await act(() => back.current.goBack());
  expect(openConfirmModal).not.toHaveBeenCalled();
  expect(back.current.message).toMatch(/no earlier version/);
});

it('says what went wrong and can be pressed again', async () => {
  api.goBack.mockRejectedValue(
    new Error(
      "Error invoking remote method 'affine-ipc-api': Error: Installation was not authorized"
    )
  );
  const back = start();
  await act(() => back.current.goBack());
  await yes();
  expect(back.current.message).toBe('Installation was not authorized');
  expect(back.current.busy).toBe(false);
});
