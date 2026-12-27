// @vitest-environment happy-dom
import 'fake-indexeddb/auto';

import {
  DriveClient,
  listDriveWorkspaceStates,
  setDriveWorkspaceName,
  tombstoneDriveDoc,
} from '@affine/nbstore/gdrive';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Framework } from '@toeverything/infra';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { FakeDrive } from '../../../../../common/nbstore/src/impls/gdrive/__tests__/fake-drive';

// No canvas in happy-dom, and animations are not part of the test.
vi.mock('lottie-web', () => ({ default: {} }));
vi.mock('lottie-react', () => ({ default: () => null }));

const services = vi.hoisted(() => ({ current: {} as any }));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<Record<string, unknown>>()),
  useService: () => services.current,
}));

import {
  addPendingDeletedDoc,
  addPendingDeletedWorkspace,
  getPendingDeletedDocs,
  getPendingDeletedWorkspaces,
  setGDriveAccountActive,
} from '../../modules/workspace-engine/impls/gdrive-config';
import {
  getLocalWorkspaceIds,
  LocalWorkspaceFlavoursProvider,
} from '../../modules/workspace-engine/impls/local';
import { usePullDriveWorkspaces } from './pull-workspaces';

const [ANN, BOB] = ['Ann@example.test', 'bob@example.test'];
let drives: Record<string, FakeDrive>;
let provider: any;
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
  const framework = new Framework();
  framework.service(LocalWorkspaceFlavoursProvider);
  provider = framework.provider().get(LocalWorkspaceFlavoursProvider)
    .workspaceFlavours$.value[0];
  services.current = {
    list: {
      workspaces$: {
        get value() {
          return getLocalWorkspaceIds().map(id => ({ id, flavour: 'local' }));
        },
      },
      revalidate() {},
    },
    getProfile: () => undefined,
    deleteWorkspace: ({ id }: { id: string }) => provider.deleteWorkspace(id),
  };
});

afterEach(() => {
  globalThis.BUILD_CONFIG = originalBuildConfig;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What the app does on sign-in: mark the account active, then pull. */
async function signIn(email: string) {
  vi.stubGlobal('fetch', drives[email].fetch);
  setGDriveAccountActive(true, email);
  const report = vi.fn();
  const api = { getAccessToken: async () => 'token' } as any;
  const noop = () => {};
  const hook = renderHook(() =>
    usePullDriveWorkspaces(api, true, email, report, noop)
  );
  await waitFor(() => expect(report.mock.calls.at(-1)?.[1].state).toBe('done'));
  await act(async () => {
    await hook.result.current.refresh.current?.();
  });
  hook.unmount();
}
const signOut = () => setGDriveAccountActive(false);
const onDrive = async (email: string) => {
  const states = await listDriveWorkspaceStates(client(email));
  return {
    active: states.active.map(ws => ws.id).sort(),
    deleted: states.deletedIds,
  };
};

test('a workspace deleted while signed out is deleted on its own account only', async () => {
  await setDriveWorkspaceName(client(ANN), 'old', 'Old');
  await setDriveWorkspaceName(client(ANN), 'keep', 'Keep');
  await setDriveWorkspaceName(client(BOB), 'bobs', 'Bob');
  await signIn(ANN);
  expect(getLocalWorkspaceIds().sort()).toEqual(['keep', 'old']);
  signOut();
  signOut(); // every start while signed out does this again
  await provider.deleteWorkspace('old');

  await signIn(BOB);
  expect(await onDrive(BOB)).toEqual({ active: ['bobs'], deleted: [] });
  signOut();
  await signIn(ANN);
  expect(await onDrive(ANN)).toEqual({ active: ['keep'], deleted: ['old'] });
  expect(getLocalWorkspaceIds()).not.toContain('old');
  expect(getPendingDeletedWorkspaces(ANN)).toEqual({});
});

test('a doc deleted for good while signed out is deleted on its own account only', async () => {
  for (const email of [ANN, BOB]) {
    await setDriveWorkspaceName(client(email), 'ws', 'Shared');
    // Creates the folders of the workspace.
    await tombstoneDriveDoc(client(email), 'ws', 'other');
  }
  const markers = (email: string) =>
    [...drives[email].files.values()].filter(
      file => file.appProperties?.del && file.appProperties.doc === 'note'
    ).length;
  await signIn(ANN);
  signOut();
  addPendingDeletedDoc('ws', 'note');

  await signIn(BOB);
  expect(markers(BOB)).toBe(0);
  signOut();
  await signIn(ANN);
  expect(markers(ANN)).toBe(1);
  expect(getPendingDeletedDocs(ANN)).toEqual({});
});

test('a workspace that came back from another account is not deleted later', async () => {
  await setDriveWorkspaceName(client(ANN), 'both', 'Both');
  await setDriveWorkspaceName(client(BOB), 'both', 'Both');
  await signIn(ANN);
  signOut();
  await provider.deleteWorkspace('both');
  await signIn(BOB);
  expect(getLocalWorkspaceIds()).toEqual(['both']);
  signOut();
  await signIn(ANN);
  expect(getLocalWorkspaceIds()).toEqual(['both']);
  expect((await onDrive(ANN)).active).toEqual(['both']);
});

test('a delete from an older version, stored without an account, goes to nobody', async () => {
  await setDriveWorkspaceName(client(BOB), 'old', 'Old');
  addPendingDeletedWorkspace('old');
  expect(getPendingDeletedWorkspaces(null)).toHaveProperty('old');
  await signIn(BOB);
  expect(await onDrive(BOB)).toEqual({ active: ['old'], deleted: [] });
});
