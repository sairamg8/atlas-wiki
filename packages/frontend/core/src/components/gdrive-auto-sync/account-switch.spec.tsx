// @vitest-environment happy-dom
// Workspaces of one Google account never reach the Drive or the list of another one.
import 'fake-indexeddb/auto';

import {
  DriveClient,
  listDriveWorkspaceStates,
  setDriveWorkspaceName,
} from '@affine/nbstore/gdrive';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { Framework, LiveData } from '@toeverything/infra';
import { of } from 'rxjs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { FakeDrive } from '../../../../../common/nbstore/src/impls/gdrive/__tests__/fake-drive';

// No canvas in happy-dom, and animations are not part of the test.
vi.mock('lottie-web', () => ({ default: {} }));
vi.mock('lottie-react', () => ({ default: () => null }));

const app = vi.hoisted(() => ({
  service: {} as any,
  account: { getAccessToken: async () => 'token' },
  status: null as any,
}));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<Record<string, unknown>>()),
  useService: () => app.service,
}));
vi.mock(
  '@affine/core/desktop/dialogs/setting/workspace-setting/storage/use-gdrive-account',
  async () => {
    const { useLiveData } = await import('@toeverything/infra');
    return {
      useGDriveAccountApi: () => app.account,
      useGDriveAccountStatus: () => useLiveData(app.status),
    };
  }
);
vi.mock('@tessera/module/hooks/useTodosSync', () => {
  const todos = {
    driveMeta: { connected: true, lastSyncedAt: 1, lastSummary: 'Up to date' },
    oauthStatusReady: true,
    storageHydrated: true,
    isOnline: true,
    runDriveSync: async () => ({ ok: true, status: 'synced' }),
  };
  return { useTodosContext: () => todos };
});

import {
  getGDriveSyncEnabled,
  getPendingDeletedWorkspaces,
} from '../../modules/workspace-engine/impls/gdrive-config';
import {
  getLocalWorkspaceIds,
  LocalWorkspaceFlavoursProvider,
  setLocalWorkspaceIds,
} from '../../modules/workspace-engine/impls/local';
import { GDriveAutoSync } from './index';

const [ANN, BOB] = ['Ann@example.test', 'bob@example.test'];
let drives: Record<string, FakeDrive>;
let provider: any;
/** Workspaces whose engine ran with Google Drive, per account. */
let synced: Set<string>;
const client = (email: string) =>
  new DriveClient({
    getAccessToken: async () => 'token',
    fetch: drives[email].fetch,
  });
const originalBuildConfig = globalThis.BUILD_CONFIG;

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  // Same storage path as the Android app; Electron uses the same functions.
  globalThis.BUILD_CONFIG = { ...originalBuildConfig, isAndroid: true };
  drives = { [ANN]: new FakeDrive(), [BOB]: new FakeDrive() };
  synced = new Set();
  app.status = new LiveData({ state: 'signed-out' });
  const framework = new Framework();
  framework.service(LocalWorkspaceFlavoursProvider);
  provider = framework.provider().get(LocalWorkspaceFlavoursProvider)
    .workspaceFlavours$.value[0];
  const engineRuns = (id: string) => {
    if (getGDriveSyncEnabled(id))
      synced.add(`${id} on ${app.status.value.email}`);
  };
  app.service = {
    list: {
      workspaces$: provider.workspaces$,
      revalidate: () => provider.revalidate(),
      waitForRevalidation: async () => provider.revalidate(),
    },
    getProfile: ({ id }: { id: string }) => ({
      name$: new LiveData(id),
      profile$: new LiveData({ name: id }),
      isLoading$: new LiveData(false),
    }),
    reconfigureWorkspace: async ({ id }: { id: string }) => engineRuns(id),
    deleteWorkspace: ({ id }: { id: string }) => provider.deleteWorkspace(id),
    open: ({ metadata }: { metadata: { id: string } }) => {
      engineRuns(metadata.id);
      return {
        dispose: () => {},
        workspace: {
          name$: { value: metadata.id },
          engine: {
            doc: {
              state$: of({ synced: true }),
              waitForSynced: async () => {},
            },
            blob: {
              fullDownload: async () => {},
              state$: of({ uploading: 0, downloading: 0, error: 0 }),
            },
          },
        },
      };
    },
  };
});

afterEach(() => {
  cleanup();
  globalThis.BUILD_CONFIG = originalBuildConfig;
  vi.unstubAllGlobals();
});

const start = () => renderHook(() => null, { wrapper: GDriveAutoSync });
const list = () => provider.workspaces$.value.map((w: any) => w.id).sort();
const shows = (...ids: string[]) => waitFor(() => expect(list()).toEqual(ids));
const signIn = async (email: string) => {
  // Slower than a message to the other tabs, like any network.
  const drive = drives[email];
  vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
    await new Promise(resolve => setTimeout(resolve, 5));
    return drive.fetch(...args);
  });
  await act(async () => app.status.next({ state: 'signed-in', email }));
};
const signOut = () => act(async () => app.status.next({ state: 'signed-out' }));
const idle = () => act(() => new Promise(resolve => setTimeout(resolve, 100)));
const onDrive = async (email: string) => {
  const states = await listDriveWorkspaceStates(client(email));
  return {
    active: states.active.map(ws => ws.id).sort(),
    deleted: states.deletedIds,
  };
};
const create = (id: string) =>
  act(async () => {
    setLocalWorkspaceIds(ids => [...ids, id]);
    provider.revalidate();
  });

test('another account gets its own workspaces, and the first one finds its own again', async () => {
  await setDriveWorkspaceName(client(ANN), 'anns', 'Ann');
  await setDriveWorkspaceName(client(BOB), 'bobs', 'Bob');
  start();
  await signIn(ANN);
  await shows('anns');
  await signOut();
  await create('written-signed-out');
  await shows('anns', 'written-signed-out');

  await signIn(BOB);
  await shows('bobs');
  await create('new-for-bob');
  await shows('bobs', 'new-for-bob');
  await waitFor(async () =>
    expect(await onDrive(BOB)).toEqual({
      active: ['bobs', 'new-for-bob'],
      deleted: [],
    })
  );
  expect(getGDriveSyncEnabled('anns')).toBe(false);
  expect(synced).not.toContain(`anns on ${BOB}`);
  expect(synced).not.toContain(`written-signed-out on ${BOB}`);

  await signOut();
  await shows('bobs', 'new-for-bob');
  await signIn(ANN);
  await shows('anns', 'written-signed-out');
  await waitFor(() => expect(synced).toContain(`written-signed-out on ${ANN}`));
  await waitFor(async () =>
    expect((await onDrive(ANN)).active).toEqual(['anns', 'written-signed-out'])
  );
  expect((await onDrive(BOB)).active).toEqual(['bobs', 'new-for-bob']);
});

test('the first account to sign in takes the workspaces made before', async () => {
  start();
  await create('before');
  await signIn(ANN);
  await waitFor(async () =>
    expect((await onDrive(ANN)).active).toEqual(['before'])
  );
  await shows('before');
});

test('a workspace that is on both Drives can be deleted from one of them', async () => {
  await setDriveWorkspaceName(client(ANN), 'both', 'Both');
  await setDriveWorkspaceName(client(BOB), 'both', 'Both');
  start();
  await signIn(ANN);
  await shows('both');
  await signOut();
  await signIn(BOB);
  await idle();
  await shows('both');

  await act(async () => provider.deleteWorkspace('both'));
  await shows();
  await waitFor(async () =>
    expect(await onDrive(BOB)).toEqual({ active: [], deleted: ['both'] })
  );
  // Ann's copy, with what she has not uploaded yet, is still on this device.
  expect(getLocalWorkspaceIds()).toEqual(['both']);
  await signOut();
  await signIn(ANN);
  await shows('both');
  await idle();
  expect(await onDrive(ANN)).toEqual({ active: ['both'], deleted: [] });
  expect(getPendingDeletedWorkspaces(ANN)).toEqual({});
});
