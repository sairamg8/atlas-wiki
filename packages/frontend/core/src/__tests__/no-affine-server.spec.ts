import { spawnSync } from 'node:child_process';

import { expect, it } from 'vitest';

// Atlas is its own app. Code that loads something must not ask a server of AFFiNE.
it('loads nothing from a server of AFFiNE', () => {
  const { status, stdout } = spawnSync(
    'git',
    [
      'grep',
      '-nE',
      '(cdn|assets?|static)\\.affine\\.|affine\\.run|affineassets|toeverything\\.workers|app\\.affine\\.pro/api',
      '--',
      'packages/frontend/core/src',
      'packages/frontend/component/src',
      'packages/frontend/apps/*/src',
      'packages/common/*/src',
      'blocksuite/affine/*.ts',
      'tools/utils/src',
      ':!**/__tests__/**',
      ':!*.spec.ts*',
      // The table of the editor: the app gives every font there its own address.
      ':!blocksuite/affine/shared/src/services/font-loader/config.ts',
    ],
    { encoding: 'utf8' }
  );
  expect(stdout).toBe('');
  // 1: git looked and found nothing.
  expect(status).toBe(1);
});
