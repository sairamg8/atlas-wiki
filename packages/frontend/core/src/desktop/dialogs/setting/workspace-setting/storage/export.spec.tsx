/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { Framework, FrameworkRoot, type Identifier } from '@toeverything/infra';
import type { ComponentProps, ReactNode } from 'react';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const notify = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('@affine/component', () => ({ notify }));
vi.mock('@affine/component/setting-components', () => ({
  SettingRow: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@affine/component/ui/button', () => ({
  Button: ({ children, onClick }: ComponentProps<'button'>) => (
    <button onClick={onClick}>{children}</button>
  ),
}));
vi.mock('@affine/i18n', () => ({
  useI18n: () => new Proxy({}, { get: (_, key) => () => String(key) }),
}));
vi.mock('@affine/track', () => ({
  default: { $: { settingsPanel: { workspace: { export: () => {} } } } },
}));
vi.mock('@affine/core/modules/desktop-api', async () => {
  const { createIdentifier } = await import('@toeverything/infra');
  return { DesktopApiService: createIdentifier('DesktopApiService') };
});

import { DesktopApiService } from '@affine/core/modules/desktop-api';
import { setGDriveSyncEnabled } from '@affine/core/modules/workspace-engine/impls/gdrive-config';

import { DesktopExportPanel } from './export';

beforeEach(() => {
  const state = new Map<string, unknown>();
  vi.stubGlobal('BUILD_CONFIG', { ...BUILD_CONFIG, isElectron: true });
  vi.stubGlobal('__sharedStorage', {
    globalState: {
      get: (key: string) => state.get(key),
      set: (key: string, value: unknown) => state.set(key, value),
    },
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function open(
  id: string,
  failed = 0,
  result: {
    filePath?: string;
    error?: string;
    detail?: string;
    canceled?: boolean;
  } = { filePath: '/backup' }
) {
  const steps: string[] = [];
  const saveDBFileAs = vi.fn(async () => {
    steps.push('save');
    return result;
  });
  const state$ = new BehaviorSubject({ error: failed });
  const workspace = {
    id,
    flavour: 'local',
    name$: { getValue: () => 'Notes' },
    engine: {
      blob: {
        state$,
        fullDownload: async () => void steps.push('download'),
      },
      doc: { waitForSynced: async () => void steps.push('sync') },
    },
  } as unknown as ComponentProps<typeof DesktopExportPanel>['workspace'];
  const framework = new Framework();
  framework.impl(DesktopApiService as unknown as Identifier<object>, {
    handler: { dialog: { saveDBFileAs } },
  });
  const view = render(
    <FrameworkRoot framework={framework.provider()}>
      <DesktopExportPanel workspace={workspace} />
    </FrameworkRoot>
  );
  fireEvent.click(view.getByText('Full Backup'));
  return { steps, view };
}

it('fetches the files of a Drive workspace before a full backup', async () => {
  setGDriveSyncEnabled('drive', true);
  const { steps } = open('drive');
  await waitFor(() => expect(steps).toEqual(['download', 'sync', 'save']));
});

it('says so instead of making a backup without some files', async () => {
  setGDriveSyncEnabled('drive', true);
  const { steps } = open('drive', 2);
  await waitFor(() => expect(notify.error).toHaveBeenCalled());
  expect(steps).toEqual(['download', 'sync']);
});

it('saves a workspace that is only on this computer right away', async () => {
  const { steps } = open('local');
  await waitFor(() => expect(steps).toEqual(['save']));
});

it('checks for new Drive files again after canceling a backup', async () => {
  setGDriveSyncEnabled('drive', true);
  const { steps, view } = open('drive', 0, { canceled: true });
  await waitFor(() => expect(steps).toHaveLength(3));
  fireEvent.click(view.getByText('Full Backup'));
  await waitFor(() =>
    expect(steps).toEqual([
      'download',
      'sync',
      'save',
      'download',
      'sync',
      'save',
    ])
  );
  expect(notify.success).not.toHaveBeenCalled();
});

it('never reports success for a missing backup path', async () => {
  open('local', 0, {});
  await waitFor(() => expect(notify.error).toHaveBeenCalled());
  expect(notify.success).not.toHaveBeenCalled();
});

it('shows the storage error from the desktop process', async () => {
  open('local', 0, { error: 'UNKNOWN_ERROR', detail: 'ENOSPC' });
  await waitFor(() =>
    expect(notify.error).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'ENOSPC' })
    )
  );
});
