import { Framework } from '@toeverything/infra';
import { beforeEach, expect, test, vi } from 'vitest';

const { native, plan, inSteps } = vi.hoisted(() => ({
  native: vi.fn(async () => 'native'),
  plan: vi.fn(async () => ({ batch: {} })),
  inSteps: vi.fn(async () => 'own'),
}));

vi.mock('@affine/core/blocksuite/manager/store', () => ({
  getStoreManager: () => ({
    config: { init: () => ({ value: { get: () => [] } }) },
  }),
}));
vi.mock('@affine/core/desktop/dialogs/import/commit-service', () => ({
  ImportCommitService: class {},
}));
vi.mock('@affine/core/desktop/dialogs/import/commit-in-steps', () => ({
  commitInSteps: inSteps,
}));
vi.mock('@affine/core/desktop/dialogs/import/native-backend', () => ({
  commitNativeImport: native,
}));
vi.mock('@blocksuite/affine/widgets/linked-doc', () => ({
  BearTransformer: { planBearBackup: plan },
  MarkdownTransformer: { planMarkdownZip: plan },
  ObsidianTransformer: { planObsidianVault: plan },
}));
vi.mock('../../workspace', () => ({ getAFFiNEWorkspaceSchema: () => ({}) }));

import { ImportService } from './service';

const framework = new Framework();
framework.service(
  ImportService,
  () =>
    new ImportService(
      { workspace: { docCollection: {} } } as never,
      {} as never,
      {} as never,
      {} as never
    )
);
const service = framework.provider().get(ImportService);
const file = (bytes: number) => {
  const result = new File(['x'], 'notes.zip');
  Object.defineProperty(result, 'size', { value: bytes });
  return result;
};

beforeEach(() => {
  vi.clearAllMocks();
  BUILD_CONFIG.isElectron = true;
});

test('the desktop app reads an import itself: the native reader keeps less', async () => {
  expect(await service.importMarkdownZip(file(1000))).toBe('own');
  expect(await service.importBearBackup(file(1000))).toBe('own');
  expect(await service.importObsidianVault([file(1000)])).toBe('own');
  expect(plan).toHaveBeenCalledTimes(3);
  expect(native).not.toHaveBeenCalled();
});

test('only what is too large to hold at once goes to the native reader', async () => {
  expect(await service.importMarkdownZip(file(2 ** 30))).toBe('native');
  expect(
    await service.importObsidianVault([file(2 ** 28), file(2 ** 28)])
  ).toBe('native');
  expect(plan).not.toHaveBeenCalled();
});
