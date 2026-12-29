import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

it('About shows the version of Atlas', () => {
  const root = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(BUILD_CONFIG.appVersion).toBe(root.version);
});
