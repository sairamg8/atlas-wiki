import 'fake-indexeddb/auto';
import { createInitialSnapshot } from '@tessera/core';
import { expect, test, vi } from 'vitest';

test('an upload that was overwritten is still known after a restart', async () => {
  const before = createInitialSnapshot(1_000);
  const earlier = await import('./driveSyncOverwritten');
  earlier.readUploads(before, { uploads: ['first'] });
  earlier.rememberUpload('file', earlier.nameUpload(before), before);
  await (await import('./idbStore')).idbWritesDone();

  vi.resetModules();
  const { baseBeforeOverwrite, loadLastUpload, readUploads } =
    await import('./driveSyncOverwritten');
  const base = createInitialSnapshot(2_000);
  const remote = createInitialSnapshot(3_000);
  readUploads(remote, { uploads: ['first', 'theirs'] });
  await loadLastUpload();
  expect(baseBeforeOverwrite(base, remote, 'file')).toEqual(before);
  expect(baseBeforeOverwrite(base, remote, 'another file')).toBe(base);
});
