/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@affine/component', () => ({ notify }));
vi.mock('@affine/component/setting-components', () => ({
  SettingRow: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@affine/component/ui/button', () => ({ Button: 'button' }));
vi.mock('@affine/core/components/gdrive-auto-sync/activity', () => ({}));
vi.mock('./use-gdrive-account', () => ({}));

import { GDriveAccountRows } from './gdrive-sync';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

function copy() {
  const api = {
    getStatus: vi.fn(),
    onStatusChanged: vi.fn(),
    startSignIn: vi.fn(),
    cancelSignIn: vi.fn(),
    signOut: vi.fn(),
    getAccessToken: vi.fn(),
  };
  const view = render(
    <GDriveAccountRows
      api={api}
      status={{ state: 'pending', userCode: 'TEST-CODE' }}
    />
  );
  fireEvent.click(view.getByText('Copy code'));
}

it('SY1 shows the clipboard error without claiming success', async () => {
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
    new Error('Clipboard permission denied')
  );
  copy();
  await waitFor(() =>
    expect(notify.error).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Clipboard permission denied' })
    )
  );
  expect(notify.success).not.toHaveBeenCalled();
});

it('SY1 confirms the code only after the clipboard accepts it', async () => {
  const pending = Promise.withResolvers<void>();
  const write = vi
    .spyOn(navigator.clipboard, 'writeText')
    .mockReturnValue(pending.promise);
  copy();
  expect(write).toHaveBeenCalledWith('TEST-CODE');
  expect(notify.success).not.toHaveBeenCalled();
  pending.resolve();
  await waitFor(() => expect(notify.success).toHaveBeenCalledOnce());
});
