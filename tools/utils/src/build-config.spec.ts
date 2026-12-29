import { readFileSync } from 'node:fs';

import { expect, test } from 'vitest';

import { getBuildConfig } from './build-config';
import { Workspace } from './workspace';

test('the app shows its own version and the AFFiNE it really has', () => {
  const root = JSON.parse(readFileSync('package.json', 'utf8'));
  const pkg = new Workspace().getPackage('@affine/electron-renderer');
  const config = getBuildConfig(pkg, { channel: 'stable', mode: 'production' });
  expect(config.appVersion).toBe(root.version);
  expect(config.editorVersion).toBe(root.affineVersion);
  expect(config.editorVersion).not.toBe(config.appVersion);
});
