// @vitest-environment happy-dom
import { cleanup, render, waitFor } from '@testing-library/react';
import { LiveData } from '@toeverything/infra';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SyncWorkspaceMetadataGuard } from './workspace-metadata';

const nbstore = vi.hoisted(() => ({
  DriveClient: class {},
  setDriveWorkspaceName: vi.fn(),
}));
const profile = vi.hoisted(() => ({ value: {} as object }));
vi.mock('@affine/nbstore/gdrive', () => nbstore);
vi.mock('@affine/core/modules/workspace', () => ({
  WorkspacesService: class {},
}));
vi.mock('@affine/core/modules/workspace-engine', () => ({
  isRemoteWorkspaceDeleted: () => false,
}));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<object>()),
  useService: () => ({
    getProfile: () => profile.value,
    reconfigureWorkspace: async () => {},
  }),
}));

const account = { getAccessToken: async () => 'token' } as never;
const meta = { id: 'ws', flavour: 'local' } as never;
const onDrive = (name: string) =>
  ({ active: [{ id: 'ws', name }], deletedIds: [] }) as never;
const view = (inventory: never | null) => (
  <SyncWorkspaceMetadataGuard api={account} meta={meta} inventory={inventory} />
);
/** The names Drive was asked to save. */
const sent = () => nbstore.setDriveWorkspaceName.mock.calls.map(c => c[2]);

let info: LiveData<{ name: string }>;

beforeEach(() => {
  vi.stubGlobal('BUILD_CONFIG', { ...BUILD_CONFIG, isAndroid: true });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  localStorage.clear();
  nbstore.setDriveWorkspaceName.mockReset().mockResolvedValue(undefined);
  info = new LiveData({ name: 'Old' });
  profile.value = {
    profile$: info,
    isLoading$: new LiveData(false),
    revalidate: () => {},
  };
});
afterEach(cleanup);

it('sends a new name again after it could not reach Drive', async () => {
  const { rerender } = render(view(onDrive('Old')));
  nbstore.setDriveWorkspaceName.mockRejectedValueOnce(new Error('offline'));
  info.next({ name: 'New' });
  await waitFor(() => expect(sent()).toEqual(['New']));
  await Promise.resolve();
  rerender(view(onDrive('Old')));
  await waitFor(() => expect(sent()).toEqual(['New', 'New']));
  rerender(view(onDrive('New')));
  expect(sent()).toEqual(['New', 'New']);
});

it('sends a name given offline after a restart of the app', async () => {
  const { unmount } = render(view(null));
  info.next({ name: 'New' });
  await Promise.resolve();
  unmount();
  render(view(onDrive('Old')));
  await waitFor(() => expect(sent()).toEqual(['New']));
});

it('does not send the old name of a workspace that was renamed elsewhere', () => {
  render(view(onDrive('New')));
  expect(sent()).toEqual([]);
});
