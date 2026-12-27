/** @vitest-environment happy-dom */
import { Framework, type Identifier } from '@toeverything/infra';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../desktop-api', async () => {
  const { createIdentifier } = await import('@toeverything/infra');
  return { DesktopApiService: createIdentifier('DesktopApiService') };
});

import { DesktopApiService } from '../../desktop-api';
import {
  getGDriveSyncEnabled,
  getPendingDeletedWorkspaces,
  setGDriveSyncEnabled,
} from './gdrive-config';
import {
  bindNativeLocalWorkspaceDelete,
  getLocalWorkspaceIds,
  LocalWorkspaceFlavoursProvider,
  setLocalWorkspaceIds,
} from './local';

const moveToTrash = vi.fn(async (_id: string) => {});

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(['desktop', 'android'])(
  'keeps a workspace after a failed %s deletion',
  async platform => {
    localStorage.clear();
    bindNativeLocalWorkspaceDelete(moveToTrash);
    const state = new Map<string, unknown>();
    const sharedStorage = {
      globalState: {
        ready: Promise.resolve(),
        get: (key: string) => structuredClone(state.get(key)),
        set: (key: string, value: unknown) => state.set(key, value),
      },
    };
    vi.stubGlobal('BUILD_CONFIG', {
      ...BUILD_CONFIG,
      isElectron: platform === 'desktop',
      isAndroid: platform === 'android',
    });
    vi.stubGlobal('__sharedStorage', sharedStorage);
    const framework = new Framework();
    framework
      .service(LocalWorkspaceFlavoursProvider)
      .impl(DesktopApiService as unknown as Identifier<object>, {
        handler: {
          workspace: { listLocalWorkspaceIds: async () => [], moveToTrash },
        },
        sharedStorage,
      });
    const [provider] = framework.provider().get(LocalWorkspaceFlavoursProvider)
      .workspaceFlavours$.value;
    setLocalWorkspaceIds(['notes']);
    setGDriveSyncEnabled('notes', true);

    moveToTrash.mockImplementationOnce(async () => {
      expect(getPendingDeletedWorkspaces()).toEqual({});
      throw new Error('ENOSPC');
    });
    await expect(provider.deleteWorkspace('notes')).rejects.toThrow('ENOSPC');
    expect(getLocalWorkspaceIds()).toEqual(['notes']);
    expect(getGDriveSyncEnabled('notes')).toBe(true);
    // Drive would otherwise delete the workspace on every device.
    expect(getPendingDeletedWorkspaces()).toEqual({});

    await provider.deleteWorkspace('notes');
    expect(getLocalWorkspaceIds()).toEqual([]);
    expect(Object.keys(getPendingDeletedWorkspaces())).toEqual(['notes']);
  }
);

it('reports a refused workspace list write and keeps the previous list', () => {
  vi.stubGlobal('BUILD_CONFIG', { ...BUILD_CONFIG, isElectron: false });
  const storage = new Map<string, string>();
  let full = false;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem(key: string, value: string) {
      if (full) throw new DOMException('', 'QuotaExceededError');
      storage.set(key, value);
    },
  });
  setLocalWorkspaceIds(['first']);
  const add = () => setLocalWorkspaceIds(ids => [...ids, 'second']);
  full = true;
  expect(add).toThrow(expect.objectContaining({ name: 'QuotaExceededError' }));
  expect(getLocalWorkspaceIds()).toEqual(['first']);
  full = false;
  add();
  expect(getLocalWorkspaceIds()).toEqual(['first', 'second']);
});
