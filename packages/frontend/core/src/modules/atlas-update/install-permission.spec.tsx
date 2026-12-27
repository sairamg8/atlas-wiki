// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const services = vi.hoisted(() => ({ desktop: undefined as unknown }));
vi.mock('@affine/component', () => ({ notify }));
vi.mock('@affine/core/modules/desktop-api', () => ({
  DesktopApiService: class {},
}));
vi.mock('@toeverything/infra', () => ({
  useServiceOptional: () => services.desktop,
}));

import { bindUpdateApi, type UpdateInfo, useUpdateController } from './index';

// Android: installing needs the "install unknown apps" permission. `install`
// opens its settings page when it is missing.
let allowed = false;
const install = vi.fn(async () => {
  if (!allowed)
    throw new Error(
      'Allow installs from Atlas Wiki. The update continues when you come back to the app.'
    );
});
const canInstall = vi.fn(async () => ({ allowed }));
const check = vi.fn(async () => ({
  update: { version: '1.2.3', ready: true, bytes: 12 } as UpdateInfo,
}));
const show = (visibility: 'visible' | 'hidden') =>
  Object.defineProperty(document, 'visibilityState', {
    value: visibility,
    configurable: true,
  });
const comeBack = () =>
  act(async () => {
    show('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
  });
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  allowed = false;
  show('visible');
  services.desktop = undefined;
  bindUpdateApi({ check, install, canInstall });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('opens the permission page once, however often the user comes back', async () => {
  const { result } = renderHook(() => useUpdateController());
  await wait(15_000);
  expect(install).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 3; i++) await comeBack();
  expect(install).toHaveBeenCalledTimes(1);
  // Coming back does not download or hash the package again either.
  expect(check).toHaveBeenCalledTimes(1);
  // The six-hour check must not open it again.
  await wait(6 * 60 * 60 * 1000);
  expect(check).toHaveBeenCalledTimes(2);
  expect(install).toHaveBeenCalledTimes(1);
  expect(result.current.phase).toBe('waiting');
  expect(result.current.message).toContain('Android settings');
});

it('installs when the user comes back with the permission', async () => {
  const { result } = renderHook(() => useUpdateController());
  await wait(15_000);
  await comeBack();
  allowed = true;
  await comeBack();
  expect(install).toHaveBeenCalledTimes(2);
  expect(result.current.message).toBe(
    'Finish the update in the system installer.'
  );
  await comeBack();
  expect(install).toHaveBeenCalledTimes(2);
});

it('does not loop when the host cannot tell', async () => {
  bindUpdateApi({ check, install });
  renderHook(() => useUpdateController());
  await wait(15_000);
  for (let i = 0; i < 3; i++) await comeBack();
  expect(install).toHaveBeenCalledTimes(1);
});

it('does not ask again in a tab opened after the prompt was refused', async () => {
  allowed = true;
  check.mockResolvedValueOnce({
    update: { version: '1.2.3', ready: true, bytes: 12, declined: true },
  } as Awaited<ReturnType<typeof check>>);
  const { result } = renderHook(() => useUpdateController());
  await wait(15_000);
  expect(install).not.toHaveBeenCalled();
  expect(result.current.message).toContain('installs at the next start');
});

it('opens the system installer once, and only while the app is on screen', async () => {
  allowed = true;
  show('hidden');
  const { result } = renderHook(() => useUpdateController());
  await wait(15_000);
  expect(install).not.toHaveBeenCalled();
  await comeBack();
  expect(install).toHaveBeenCalledTimes(1);
  // Cancelled there: Android does not tell the app. Ask again at the next start.
  for (let i = 0; i < 3; i++) await wait(6 * 60 * 60 * 1000);
  await comeBack();
  expect(install).toHaveBeenCalledTimes(1);
  expect(result.current.message).toContain('at the next start');
});

it('tries again soon when the release server was not reached', async () => {
  allowed = true;
  const noConnection = new Error('No connection (net::ERR_NAME_NOT_RESOLVED)');
  check.mockRejectedValueOnce(noConnection).mockRejectedValueOnce(noConnection);
  const { result } = renderHook(() => useUpdateController());
  await wait(15_000);
  expect(result.current.message).toContain('ERR_NAME_NOT_RESOLVED');
  await wait(10 * 60 * 1000);
  expect(check).toHaveBeenCalledTimes(2);
  // Wi-Fi is up.
  const online = () =>
    act(async () => window.dispatchEvent(new Event('online')));
  await online();
  expect(check).toHaveBeenCalledTimes(3);
  expect(install).toHaveBeenCalledTimes(1);
  await online();
  await wait(60 * 60 * 1000);
  expect(check).toHaveBeenCalledTimes(3);
});

it('keeps to the regular checks when the server has no release', async () => {
  check.mockRejectedValueOnce(new Error('No release is published yet'));
  renderHook(() => useUpdateController());
  await wait(60 * 60 * 1000);
  expect(check).toHaveBeenCalledTimes(1);
});

it('desktop: a refused password counts for every tab', async () => {
  services.desktop = { handler: { atlasUpdate: { check, install } } };
  check.mockResolvedValueOnce({
    update: { version: '1.2.3', ready: true, bytes: 12, declined: true },
  });
  renderHook(() => useUpdateController());
  await wait(15_000);
  expect(check).toHaveBeenCalledTimes(1);
  expect(install).not.toHaveBeenCalled();
  expect(notify.success).not.toHaveBeenCalled();
});

it('says once that an announced install did not work', async () => {
  services.desktop = { handler: { atlasUpdate: { check, install } } };
  install.mockRejectedValue(new Error('Install failed: disk full'));
  renderHook(() => useUpdateController());
  await wait(15_000);
  await wait(6 * 60 * 60 * 1000);
  expect(install).toHaveBeenCalledTimes(2);
  expect(notify.success).toHaveBeenCalledTimes(1);
  expect(notify.error).toHaveBeenCalledExactlyOnceWith({
    title: 'Atlas Wiki 1.2.3 was not installed',
    message: 'Install failed: disk full',
  });
});
