// @vitest-environment happy-dom
import * as config from '@affine/core/modules/workspace-engine/impls/gdrive-config';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { usePullDriveWorkspaces } from './pull-workspaces';

const nbstore = vi.hoisted(() => ({
  DriveClient: class {},
  listDriveWorkspaceStates: vi.fn(),
  deleteDriveWorkspace: vi.fn(),
  tombstoneDriveDoc: vi.fn(async () => true),
}));
const workspaces = vi.hoisted(() => ({ value: [] as { id: string }[] }));
vi.mock('@affine/nbstore/gdrive', () => nbstore);
vi.mock('@affine/core/modules/workspace', () => ({
  WorkspacesService: class {},
  WorkspaceProfileCacheStore: class {},
}));
vi.mock('@affine/core/modules/workspace-engine', () => ({
  _addLocalWorkspace: vi.fn(),
  LOCAL_WORKSPACE_CHANGED_BROADCAST_CHANNEL_KEY: 'workspaces-changed',
  markRemoteWorkspaceDeleted: vi.fn(),
}));
const unsent = vi.hoisted(() => vi.fn(async () => false));
vi.mock('@affine/core/modules/workspace-engine/impls/unsent-docs', () => ({
  hasUnsentDocs: unsent,
}));
const notify = vi.hoisted(() =>
  Object.assign(vi.fn(), { warning: vi.fn(), error: vi.fn() })
);
vi.mock('@affine/component', () => ({ notify }));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<Record<string, unknown>>()),
  useService: () => service,
}));
const service = {
  list: { workspaces$: workspaces, revalidate: vi.fn() },
  deleteWorkspace: vi.fn(async () => {}),
};

const account = { getAccessToken: async () => 'token' } as never;
const email = 'a@example.com';

async function pullOnce() {
  const report = vi.fn();
  const removeActivity = vi.fn();
  const { result, unmount } = renderHook(() =>
    usePullDriveWorkspaces(account, true, email, report, removeActivity)
  );
  await waitFor(() => expect(result.current.inventory).not.toBeNull());
  await result.current.refresh.current?.();
  unmount();
}

beforeEach(() => {
  vi.stubGlobal('BUILD_CONFIG', { ...BUILD_CONFIG, isAndroid: true });
  localStorage.clear();
  workspaces.value = [{ id: 'ws' }];
  vi.clearAllMocks();
  nbstore.listDriveWorkspaceStates.mockResolvedValue({
    active: [],
    deletedIds: [],
  });
});

it('keeps a workspace delete pending until Drive removed all of its files', async () => {
  config.addPendingDeletedWorkspace('old', 5, email);
  // It failed after the marker was written, so Drive lists it as deleted.
  nbstore.deleteDriveWorkspace.mockRejectedValue(new Error('offline'));
  nbstore.listDriveWorkspaceStates.mockResolvedValue({
    active: [],
    deletedIds: ['old'],
  });
  await pullOnce();
  expect(config.getPendingDeletedWorkspaces(email)).toEqual({ old: 5 });
  nbstore.deleteDriveWorkspace.mockResolvedValue(undefined);
  await pullOnce();
  expect(config.getPendingDeletedWorkspaces(email)).toEqual({});
});

it.each([
  ['everything was sent', false, 1],
  ['it has unsent edits', true, 0],
])('a workspace deleted on another device: %s', async (_, edits, deletes) => {
  unsent.mockResolvedValue(edits);
  nbstore.listDriveWorkspaceStates.mockResolvedValue({
    active: [],
    deletedIds: ['ws'],
  });
  service.deleteWorkspace.mockImplementation(async () => {
    workspaces.value = [];
  });
  await pullOnce();
  expect(service.deleteWorkspace).toHaveBeenCalledTimes(deletes);
  // Two rounds, one message.
  expect(notify.warning).toHaveBeenCalledTimes(1 - deletes);
  expect(notify).toHaveBeenCalledTimes(deletes);
});

it('ignores an old delete prompt after leaving the account', async () => {
  unsent.mockResolvedValue(true);
  nbstore.listDriveWorkspaceStates.mockResolvedValue({
    active: [],
    deletedIds: ['ws'],
  });
  await pullOnce();
  await notify.warning.mock.calls[0][0].actions[0].onClick();
  expect(service.deleteWorkspace).not.toHaveBeenCalled();
});

it('sends a deletion at once, not at the next round', async () => {
  nbstore.deleteDriveWorkspace.mockResolvedValue(undefined);
  const { result, unmount } = renderHook(() =>
    usePullDriveWorkspaces(account, true, email, vi.fn(), vi.fn())
  );
  await waitFor(() => expect(result.current.inventory).not.toBeNull());
  config.addPendingDeletedWorkspace('gone', 7, email);
  const list = new BroadcastChannel('workspaces-changed');
  list.postMessage('gone');
  await waitFor(() =>
    expect(config.getPendingDeletedWorkspaces(email)).toEqual({})
  );
  list.close();
  unmount();
});
