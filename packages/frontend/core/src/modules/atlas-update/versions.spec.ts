import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

it('About shows the version of Atlas and the AFFiNE it really has', () => {
  const root = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(root.affineVersion).toMatch(/^\d+\.\d+\.\d+|^[0-9a-f]{12}$/);
  expect(BUILD_CONFIG.appVersion).toBe(root.version);
  expect(BUILD_CONFIG.editorVersion).toBe(root.affineVersion);
});
