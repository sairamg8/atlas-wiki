// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { StartPage } from './start-page';

const account = vi.hoisted(() => ({ state: 'signed-out' }));
vi.mock(
  '@affine/core/desktop/dialogs/setting/workspace-setting/storage/use-gdrive-account',
  () => ({
    useGDriveAccountApi: () => ({}),
    useGDriveAccountStatus: () => account,
  })
);
vi.mock(
  '@affine/core/desktop/dialogs/setting/workspace-setting/storage/gdrive-sync',
  () => ({ GDriveAccountRows: () => null })
);
vi.mock('@affine/core/modules/dialogs', () => ({
  GlobalDialogService: class {},
}));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<Record<string, unknown>>()),
  useService: () => ({}),
}));

afterEach(cleanup);

it.each([
  ['signed-out', 1],
  ['signed-in', 0],
])(
  'offers the Google sign-in only without an account: %s',
  (state, buttons) => {
    account.state = state;
    render(<StartPage onCreate={() => {}} creating={false} error={null} />);
    expect(screen.queryAllByText('Sign in with Google')).toHaveLength(buttons);
  }
);
