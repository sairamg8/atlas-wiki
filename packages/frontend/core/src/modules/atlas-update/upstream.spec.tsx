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
  dryRun: vi.fn(),
  publish: vi.fn(),
}));
vi.mock('@affine/component', () => ({
  notify,
  Button: 'button',
  RadioGroup: () => null,
}));
vi.mock('@affine/component/setting-components', () => ({
  SettingWrapper: ({ children }: { children: ReactNode }) => children,
  SettingRow: ({ name, desc, children }: Record<string, ReactNode>) => (
    <div>
      {name}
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

it('DE4 offers once, respects Not now, and requires an explicit Update for the displayed commit', async () => {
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
  fireEvent.click(screen.getByText('Update'));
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
  expect(api.dryRun).toHaveBeenCalledWith('stable');
  expect(api.publish).not.toHaveBeenCalled();
  api.publish.mockRejectedValueOnce(new Error('Insufficient disk space'));
  fireEvent.click(screen.getByText('Build and publish again'));
  await flush();
  expect(api.publish).toHaveBeenCalledOnce();
  expect(api.update).not.toHaveBeenCalled();
  expect(screen.getByText('Insufficient disk space')).toBeTruthy();
});
