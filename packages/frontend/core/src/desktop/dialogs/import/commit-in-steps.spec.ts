import type { ImportBatch } from '@blocksuite/affine/widgets/linked-doc';
import { expect, test, vi } from 'vitest';

import { commitInSteps } from './commit-in-steps';

const batch = (count: number) =>
  ({
    docs: Array.from({ length: count }, (_, i) => ({ id: `${i}` })),
    blobs: [{ blobId: 'blob' }],
    folders: [{ name: 'Folder' }],
    warnings: [{ code: 'w' }],
    entryId: '0',
    done: true,
  }) as unknown as ImportBatch;

const service = () => ({
  commitBatch: vi.fn(async ({ docs, warnings, ...rest }: ImportBatch) => ({
    docIds: docs.map(doc => doc.id),
    warnings: warnings ?? [],
    entryId: rest.entryId,
  })),
});

test('an import is written in steps, files first and folders last', async () => {
  const commit = service();
  const onProgress = vi.fn();
  const result = await commitInSteps(batch(45), commit, { onProgress });
  expect(result.docIds).toHaveLength(45);
  expect(result.warnings).toHaveLength(1);
  expect(result.entryId).toBe('0');
  expect(
    commit.commitBatch.mock.calls.map(([step]) => [
      step.docs.length,
      step.blobs.length,
      step.folders?.length ?? 0,
      step.done,
    ])
  ).toEqual([
    [20, 1, 0, false],
    [20, 0, 0, false],
    [5, 0, 1, true],
  ]);
  expect(onProgress.mock.calls.map(([{ completed }]) => completed)).toEqual([
    0, 20, 40,
  ]);
});

test('an import can be cancelled between two steps', async () => {
  const commit = service();
  const controller = new AbortController();
  commit.commitBatch.mockImplementationOnce(async () => {
    controller.abort();
    return { docIds: [], warnings: [], entryId: undefined };
  });
  await expect(
    commitInSteps(batch(45), commit, { signal: controller.signal })
  ).rejects.toThrow('Import cancelled');
  expect(commit.commitBatch).toHaveBeenCalledTimes(1);
});

test('an import without docs still writes its files', async () => {
  const commit = service();
  await commitInSteps(batch(0), commit);
  expect(commit.commitBatch).toHaveBeenCalledTimes(1);
});
