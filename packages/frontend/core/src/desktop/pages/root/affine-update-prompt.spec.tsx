// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  desktop: undefined as unknown,
  notify: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock('@affine/component', () => ({ notify: mocks.notify }));
vi.mock('@affine/core/modules/desktop-api', () => ({
  DesktopApiService: class {},
}));
vi.mock('@toeverything/infra', () => ({
  useServiceOptional: () => mocks.desktop,
}));

import {
  POLL_PROMPT_MS,
  useUpstreamRuns,
} from '../../../modules/atlas-update/upstream';

const stable = { tag: 'v1.2.0', tip: 'aaa', channel: 'stable', checkedAt: '' };
const beta = {
  tag: 'v1.3.0-beta.1',
  tip: 'bbb',
  channel: 'beta',
  checkedAt: '',
};
let offer: typeof stable | null = stable;
const update = vi.fn(async (_approved: unknown) => {});

/** A fresh module per test: "asked once per app start" is module state. */
async function mountPrompt() {
  vi.resetModules();
  const { AffineUpdatePrompt } = await import('./affine-update-prompt');
  renderHook(() => AffineUpdatePrompt());
  await act(async () => vi.advanceTimersByTimeAsync(0));
}
const nextPoll = () =>
  act(async () => vi.advanceTimersByTimeAsync(POLL_PROMPT_MS));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  offer = stable;
  let toast = 0;
  mocks.notify.mockImplementation(() => ++toast);
  mocks.desktop = {
    handler: {
      atlasUpstream: {
        status: async () => ({
          available: true,
          status: null,
          history: [],
          offer,
          followed: 'stable',
        }),
        update,
      },
    },
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('sends the release named in the prompt, not the one on offer now', async () => {
  await mountPrompt();
  const prompt = mocks.notify.mock.calls[0][0];
  expect(prompt.title).toBe('AFFiNE v1.2.0 is available');
  offer = beta;
  update.mockRejectedValueOnce(
    new Error(
      "Error invoking remote method 'affine-ipc-api': Error: The release changed"
    )
  );
  await act(async () => prompt.actions[0].onClick());
  expect(update).toHaveBeenCalledExactlyOnceWith({ tag: 'v1.2.0', tip: 'aaa' });
  // The refusal is visible, not silent.
  expect(mocks.notify.error).toHaveBeenCalledExactlyOnceWith({
    title: 'AFFiNE v1.2.0 was not updated',
    message: 'The release changed',
  });
});

it('replaces the prompt when another release or commit is on offer', async () => {
  await mountPrompt();
  await nextPoll();
  expect(mocks.notify).toHaveBeenCalledTimes(1);
  expect(mocks.notify.dismiss).not.toHaveBeenCalled();
  offer = beta;
  await nextPoll();
  expect(mocks.notify.dismiss).toHaveBeenLastCalledWith(1);
  expect(mocks.notify.mock.calls[1][0].title).toContain('v1.3.0-beta.1');
  offer = { ...beta, tip: 'moved' };
  await nextPoll();
  expect(mocks.notify.dismiss).toHaveBeenLastCalledWith(2);
  expect(mocks.notify).toHaveBeenCalledTimes(3);
});

it('closes when the user chooses "Not now" in Settings or in another tab', async () => {
  await mountPrompt();
  const { result: settings } = renderHook(() => useUpstreamRuns());
  await act(async () => settings.current.skip('v1.2.0'));
  expect(mocks.notify.dismiss).toHaveBeenLastCalledWith(1);
  cleanup();
  mocks.notify.dismiss.mockClear();

  localStorage.clear();
  await mountPrompt();
  // Another tab is another page: this one gets a storage event.
  localStorage.setItem('atlas:affine-update:not-now', 'v1.2.0');
  await act(async () => window.dispatchEvent(new Event('storage')));
  expect(mocks.notify.dismiss).toHaveBeenLastCalledWith(2);
});

it('stays quiet about a release the user skipped', async () => {
  localStorage.setItem('atlas:affine-update:not-now', 'v1.2.0');
  await mountPrompt();
  expect(mocks.notify).not.toHaveBeenCalled();
});
