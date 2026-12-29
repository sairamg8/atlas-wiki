// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const notify = vi.hoisted(() =>
  Object.assign(vi.fn(), { dismiss: vi.fn(), error: vi.fn() })
);
const api = vi.hoisted(() => ({
  status: vi.fn(),
  update: vi.fn(),
  look: vi.fn(),
  dryRun: vi.fn(),
  publish: vi.fn(),
}));
vi.mock('@affine/component', () => ({
  notify,
  Button: 'button',
  RadioGroup: () => null,
  Menu: ({ items, children }: Record<string, ReactNode>) => (
    <>
      {children}
      {items}
    </>
  ),
  MenuItem: ({
    children,
    onSelect,
  }: {
    children: ReactNode;
    onSelect: () => void;
  }) => <button onClick={onSelect}>{children}</button>,
  MenuSeparator: () => null,
  MenuTrigger: ({ children }: { children: ReactNode }) => (
    <span>{children}</span>
  ),
}));
vi.mock('@affine/component/setting-components', () => ({
  SettingWrapper: ({ children }: { children: ReactNode }) => children,
  SettingRow: ({ name, desc, children }: Record<string, ReactNode>) => (
    <div>
      <span>{name}</span>
      {desc}
      {children}
    </div>
  ),
}));
vi.mock('@affine/core/modules/desktop-api', () => ({
  DesktopApiService: class {},
}));
vi.mock('@toeverything/infra', () => ({
  useServiceOptional: () => ({ handler: { atlasUpstream: api } }),
}));

import { UpstreamSettings } from '../../desktop/dialogs/setting/general-setting/about/upstream';
import { AffineUpdatePrompt } from '../../desktop/pages/root/affine-update-prompt';
import { POLL_PROMPT_MS } from './upstream';

const offer = { tag: 'v0.30.0', tip: 'a'.repeat(40), channel: 'stable' };
const state = {
  available: true,
  status: null,
  history: [],
  followed: 'stable',
  offer,
  unpublished: false,
};
const flush = (ms = 0) => act(async () => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  api.status.mockResolvedValue(state);
  notify.mockReturnValue('prompt');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it('DE4 offers once, respects Not now, and requires an explicit yes for the displayed commit', async () => {
  render(
    <>
      <AffineUpdatePrompt />
      <AffineUpdatePrompt />
      <UpstreamSettings />
    </>
  );
  await flush(POLL_PROMPT_MS);
  expect(notify).toHaveBeenCalledOnce();
  expect(notify.mock.calls[0][0].title).toContain(offer.tag);
  fireEvent.click(screen.getByText('Not now'));
  await flush(POLL_PROMPT_MS);
  expect(notify.dismiss).toHaveBeenCalledWith('prompt');
  expect(notify).toHaveBeenCalledOnce();
  expect(screen.getByText(/Skipped for now/)).toBeTruthy();
  expect(api.update).not.toHaveBeenCalled();
  expect(api.publish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Upgrade now'));
  await flush();
  expect(api.update.mock.calls).toEqual([[{ tag: offer.tag, tip: offer.tip }]]);

  const newer = { tag: 'v0.30.1', tip: 'b'.repeat(40) };
  api.status.mockResolvedValue({ ...state, offer: { ...offer, ...newer } });
  await flush(POLL_PROMPT_MS);
  expect(notify).toHaveBeenCalledTimes(2);
  api.update.mockRejectedValueOnce(new Error('Offer changed'));
  await act(async () => notify.mock.calls[1][0].actions[0].onClick());
  expect(api.update).toHaveBeenLastCalledWith(newer);
  expect(notify.error).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Offer changed' })
  );
});

it('keeps a retry separate from checking and merging an update', async () => {
  api.status.mockResolvedValue({ ...state, offer: null, unpublished: true });
  render(<UpstreamSettings />);
  await flush();
  fireEvent.click(screen.getByText('Check now'));
  expect(api.look).toHaveBeenCalledOnce();
  expect(api.dryRun).not.toHaveBeenCalled();
  expect(api.publish).not.toHaveBeenCalled();
  api.publish.mockRejectedValueOnce(new Error('Insufficient disk space'));
  fireEvent.click(screen.getByText('Build and publish again'));
  await flush();
  expect(api.publish).toHaveBeenCalledOnce();
  expect(api.update).not.toHaveBeenCalled();
  expect(screen.getByText('Insufficient disk space')).toBeTruthy();
});

it('upgrades or downgrades to a chosen version, with the dry run first', async () => {
  api.status.mockResolvedValue({
    ...state,
    offer: null,
    versions: {
      current: 'v0.29.0',
      versions: [
        { tag: 'v0.30.0-beta.1', older: false },
        { tag: 'v0.28.0', older: true },
      ],
    },
  });
  render(<UpstreamSettings />);
  await flush();
  expect(screen.getByText('Atlas Wiki has AFFiNE v0.29.0')).toBeTruthy();
  // Stable is followed, so the beta is there to choose but not proposed.
  expect(screen.getByText('Choose a version')).toBeTruthy();
  expect(screen.getByText('Upgrade')).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByRole('button', { name: 'v0.28.0' }));
  fireEvent.click(screen.getByText('Downgrade'));
  await flush();
  expect(api.dryRun).toHaveBeenLastCalledWith('v0.28.0');
  fireEvent.click(screen.getByRole('button', { name: 'v0.30.0-beta.1' }));
  fireEvent.click(screen.getByText('Upgrade'));
  await flush();
  expect(api.dryRun).toHaveBeenLastCalledWith('v0.30.0-beta.1');
  expect(api.update).not.toHaveBeenCalled();
});

it.each([
  ['Upgrade', api.dryRun],
  ['Upgrade now', api.update],
])('shows that "%s" waits for a running look', async (name, handler) => {
  api.status.mockResolvedValue({
    ...state,
    versions: {
      current: 'v0.29.0',
      versions: [{ tag: 'v0.30.0', older: false }],
    },
  });
  let started = () => {};
  handler.mockReturnValueOnce(new Promise<void>(done => (started = done)));
  render(<UpstreamSettings />);
  await flush();
  const button = screen.getByRole<HTMLButtonElement>('button', { name });
  fireEvent.click(button);
  await flush();
  expect(button.disabled).toBe(true);
  screen.getByText('Checking…');
  await act(async () => started());
  expect(button.disabled).toBe(false);
});

it('shows why it could not look for new versions', async () => {
  render(<UpstreamSettings />);
  await flush();
  api.look.mockRejectedValueOnce(new Error('Fetch failed or timed out'));
  fireEvent.click(screen.getByText('Check now'));
  await flush();
  expect(screen.getByText('Fetch failed or timed out')).toBeTruthy();
});

it('DE5 can leave a merged version that does not build', async () => {
  const versions = {
    current: 'v0.30.0',
    versions: [{ tag: 'v0.29.0', older: true }],
  };
  api.status.mockResolvedValue({
    ...state,
    offer: null,
    unpublished: true,
    versions,
  });
  render(<UpstreamSettings />);
  await flush();
  fireEvent.click(screen.getByRole('button', { name: 'v0.29.0' }));
  fireEvent.click(screen.getByText('Downgrade'));
  await flush();
  expect(api.dryRun).toHaveBeenCalledWith('v0.29.0');
});

it('lists every earlier check, also while a new one runs', async () => {
  const run = (startedAt: string, state: string) => ({
    startedAt,
    state,
    tag: 'v0.30.0',
    channel: 'stable',
    message: '',
    finishedAt: null,
    conflicts: [],
    forbidden: [],
  });
  const ended = run('2026-12-28T10:00:00Z', 'stopped');
  api.status.mockResolvedValue({
    ...state,
    status: run('2026-12-29T10:00:00Z', 'running'),
    history: [ended],
  });
  render(<UpstreamSettings />);
  await flush();
  expect(screen.getByText('Earlier checks (1)')).toBeTruthy();
  // It is the check shown above the list now.
  api.status.mockResolvedValue({ ...state, status: ended, history: [ended] });
  await flush(POLL_PROMPT_MS);
  expect(screen.queryByText(/Earlier checks/)).toBeNull();
});
