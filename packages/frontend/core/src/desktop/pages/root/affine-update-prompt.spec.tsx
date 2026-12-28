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
  type UpstreamOffer,
  type UpstreamRun,
  type UpstreamVersions,
  useUpstreamRuns,
} from '../../../modules/atlas-update/upstream';

type Offer = UpstreamOffer | null;
const stable = { tag: 'v1.2.0', tip: 'aaa', channel: 'stable', checkedAt: '' };
const beta = {
  tag: 'v1.3.0-beta.1',
  tip: 'bbb',
  channel: 'beta',
  checkedAt: '',
};
let offer: Offer = stable;
let versions: UpstreamVersions | null = null;
let run: Partial<UpstreamRun> | null = null;
const update = vi.fn(async (_approved: unknown) => {});
const dryRun = vi.fn(async (_tag: string) => {});
const look = vi.fn(async (_regular?: boolean) => {});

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
  versions = null;
  run = null;
  let toast = 0;
  mocks.notify.mockImplementation(() => ++toast);
  mocks.desktop = {
    handler: {
      atlasUpstream: {
        status: async () => ({
          available: true,
          status: run,
          history: [],
          offer,
          versions,
          followed: 'stable',
        }),
        update,
        dryRun,
        look,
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
  expect(prompt.title).toBe('Upgrade to AFFiNE v1.2.0?');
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
    title: 'AFFiNE v1.2.0 was not started',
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
  await act(async () => {
    settings.current.skip('v1.2.0');
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(mocks.notify.dismiss).toHaveBeenLastCalledWith(1);
  cleanup();
  mocks.notify.dismiss.mockClear();

  localStorage.clear();
  await mountPrompt();
  // Another tab is another page: this one gets a storage event.
  localStorage.setItem('atlas:affine-update:not-now', 'v1.2.0');
  await act(async () => {
    window.dispatchEvent(new Event('storage'));
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(mocks.notify.dismiss).toHaveBeenLastCalledWith(2);
});

it('stays quiet about a release the user skipped', async () => {
  localStorage.setItem('atlas:affine-update:not-now', 'v1.2.0');
  await mountPrompt();
  expect(mocks.notify).not.toHaveBeenCalled();
});

it('looks for new versions after the start, without starting a dry run', async () => {
  offer = null;
  await mountPrompt();
  expect(look).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTimeAsync(15_000));
  expect(look).toHaveBeenCalledExactlyOnceWith(true);
  expect(dryRun).not.toHaveBeenCalled();
});

it('announces a newer version, tries it after a yes, and asks once more', async () => {
  offer = null;
  versions = {
    current: 'v1.1.0',
    versions: [
      { tag: 'v1.3.0-beta.1', older: false },
      { tag: 'v1.2.0', older: false },
      { tag: 'v1.0.0', older: true },
    ],
  };
  await mountPrompt();
  const [news] = mocks.notify.mock.calls[0];
  // The newest of the followed line, which is stable here.
  expect(news.title).toBe('AFFiNE v1.2.0 is available');
  await act(async () => news.actions[0].onClick());
  expect(dryRun).toHaveBeenCalledExactlyOnceWith('v1.2.0');
  expect(update).not.toHaveBeenCalled();
  run = { action: 'dry-run', state: 'running', startedAt: '1', tag: 'v1.2.0' };
  await nextPoll();
  expect(mocks.notify).toHaveBeenCalledTimes(1);
  run = { ...run, state: 'passed' };
  offer = stable;
  await nextPoll();
  const [last] = mocks.notify.mock.calls[1];
  expect(last.title).toBe('Upgrade to AFFiNE v1.2.0?');
  await act(async () => last.actions[0].onClick());
  expect(update).toHaveBeenCalledExactlyOnceWith({ tag: 'v1.2.0', tip: 'aaa' });
});

it('does not announce the version the user goes back from', async () => {
  offer = { ...stable, tag: 'v1.0.0', older: true, oneWay: false };
  versions = { current: 'v1.2.0', versions: [{ tag: 'v1.0.0', older: true }] };
  await mountPrompt();
  const [prompt] = mocks.notify.mock.calls[0];
  expect(prompt.title).toBe('Go back to AFFiNE v1.0.0?');
  expect(prompt.actions[0].label).toBe('Downgrade now');
  await act(async () => prompt.actions[0].onClick());
  offer = null;
  versions = { current: 'v1.0.0', versions: [{ tag: 'v1.2.0', older: false }] };
  await nextPoll();
  expect(mocks.notify).toHaveBeenCalledTimes(1);
});

it('warns when there is no way back', async () => {
  offer = { ...stable, oneWay: true };
  await mountPrompt();
  expect(mocks.notify.mock.calls[0][0].message).toContain('cannot go back');
});

it('says once why a version did not pass', async () => {
  offer = null;
  const old = { action: 'dry-run', state: 'stopped', startedAt: '1' } as const;
  run = { ...old, tag: 'v1.1.0', message: 'Old news' };
  await mountPrompt();
  expect(mocks.notify.error).not.toHaveBeenCalled();
  run = { ...old, startedAt: '2', tag: 'v1.2.0', message: 'Review conflicts' };
  await nextPoll();
  await nextPoll();
  expect(mocks.notify.error).toHaveBeenCalledOnce();
  const [{ title, message }] = mocks.notify.error.mock.calls[0];
  expect(title).toBe('AFFiNE v1.2.0 did not pass. Nothing was changed');
  expect(message).toContain('Review conflicts');
});
