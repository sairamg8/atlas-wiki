import { expect, it } from 'vitest';

import { newerRelease } from '../../src/main/release-version';

it('compares numeric release components', () => {
  expect(newerRelease('1.1.9', 'v1.1.10')).toBe('1.1.10');
  expect(newerRelease('1.9.99', 'v1.10.0')).toBe('1.10.0');
  expect(newerRelease('1.9.99', 'v2.0.0')).toBe('2.0.0');
});

it('ignores older, equal, preview and malformed releases', () => {
  for (const tag of ['v1.1.8', 'v1.1.9', 'v2.0.0-beta', 'v2.0.0/x', null])
    expect(newerRelease('1.1.9', tag)).toBeUndefined();
});
