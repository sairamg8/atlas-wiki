// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { of } from 'rxjs';
import { expect, it, vi } from 'vitest';

import { useDriveActivity } from './activity';
import { GDriveAutoSync } from './index';
import { formatDownloadProgress } from './prefetch';

it('shows downloaded and remaining MB without treating unknown sizes as zero', () => {
  expect(
    formatDownloadProgress({ downloaded: 1250000, remaining: 450000 })
  ).toBe('1.25 MB downloaded · 0.45 MB left');
  expect(formatDownloadProgress({ downloaded: 350, remaining: null })).toBe(
    '<0.01 MB downloaded · Calculating remaining size…'
  );
  expect(formatDownloadProgress()).toBe('');
});

const entries = [
  { id: 'w1', flavour: 'local' },
  { id: 'w2', flavour: 'local' },
];
const refresh = vi.fn();
const download = vi.fn().mockRejectedValueOnce(new Error('Drive unavailable'));
const dispose = vi.fn();
const account = {};
const tasks = vi.fn(async () => ({ ok: true, status: 'synced' }));
const service = {
  list: {
    workspaces$: { value: entries },
    waitForRevalidation: async () => {},
  },
  getProfile: () => ({ name$: { value: 'Workspace' } }),
  open: ({ metadata }: { metadata: { id: string } }) => ({
    dispose,
    workspace: {
      ...metadata,
      name$: { value: metadata.id },
      engine: {
        doc: {
          state$: of({ synced: true }),
          refreshWorkspaceState: refresh,
          waitForSynced: async () => {},
        },
        blob: {
          fullDownload: download,
          state$: of({ uploading: 0, downloading: 0, error: 0 }),
        },
      },
    },
  }),
};
vi.mock(
  '@affine/core/desktop/dialogs/setting/workspace-setting/storage/use-gdrive-account',
  () => ({
    useGDriveAccountApi: () => account,
    useGDriveAccountStatus: () => ({ state: 'signed-in' }),
  })
);
vi.mock('@affine/core/modules/workspace', () => ({
  WorkspacesService: class {},
  WorkspaceProfileCacheStore: class {},
}));
vi.mock('@affine/core/modules/workspace-engine', () => ({
  _addLocalWorkspace: vi.fn(),
  LOCAL_WORKSPACE_CHANGED_BROADCAST_CHANNEL_KEY: 'workspaces-changed',
  isRemoteWorkspaceDeleted: () => false,
  markRemoteWorkspaceDeleted: vi.fn(),
}));
vi.mock('@affine/core/modules/workspace-engine/impls/gdrive-config', () => ({
  getGDriveSyncEnabled: () => true,
  setGDriveSyncEnabled: vi.fn(),
  setGDriveAccountActive: vi.fn(),
  getPendingDeletedWorkspaces: () => ({}),
  removePendingDeletedWorkspace: vi.fn(),
  getPendingDeletedDocs: () => ({}),
  removePendingDeletedDoc: vi.fn(),
}));
vi.mock('@affine/core/modules/workspace-engine/impls/gdrive-accounts', () => ({
  isWorkspaceOfAccount: () => true,
  openGDriveAccount: () => false,
  addWorkspaceToAccount: vi.fn(),
}));
vi.mock('@affine/core/modules/workspace-engine/impls/local', () => ({
  getLocalWorkspaceIds: () => [],
}));
vi.mock('@affine/nbstore/gdrive', () => ({
  DriveClient: class {},
  listDriveWorkspaces: async () => [],
  listDriveWorkspaceStates: async () => ({ active: [], deletedIds: [] }),
  deleteDriveWorkspace: vi.fn(async () => {}),
  tombstoneDriveDoc: vi.fn(async () => {}),
  setDriveWorkspaceName: vi.fn(async () => {}),
}));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<Record<string, unknown>>()),
  useService: () => service,
  useLiveData: () => entries,
}));
vi.mock('@tessera/module/hooks/useTodosSync', () => ({
  useTodosContext: () => ({
    driveMeta: { connected: true, lastSyncedAt: 1, lastSummary: 'Up to date' },
    oauthStatusReady: true,
    storageHydrated: true,
    isOnline: true,
    runDriveSync: tasks,
  }),
}));

it('prefetches workspaces without a second Todos pull, joins manual retries and retains attachment failures', async () => {
  const { result, unmount } = renderHook(() => useDriveActivity(), {
    wrapper: GDriveAutoSync,
  });
  await waitFor(() => {
    expect(tasks).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledTimes(2);
    expect(result.current.running).toBe(false);
    expect(
      result.current.rows.some(r => r.id === 'drive' && r.state === 'done')
    ).toBe(true);
  });
  expect(result.current.rows.find(r => r.id === 'w1')?.detail).toBe(
    'Drive unavailable'
  );
  expect(result.current.rows.find(r => r.id === 'w2')?.state).toBe('done');
  await act(async () => {
    const sync = result.current.syncAll;
    if (!sync) throw new Error('Expected sync control');
    await Promise.all([sync(), sync()]);
  });
  expect(tasks).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(download).toHaveBeenCalledTimes(4);
  expect(dispose).toHaveBeenCalledTimes(4);
  expect(result.current.rows.every(r => r.state === 'done')).toBe(true);
  expect(result.current.events[0]?.detail).toBe('Drive unavailable');
  unmount();
});
