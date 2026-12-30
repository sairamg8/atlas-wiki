import { expect, test } from 'vitest';

import { fileNameOf } from './file-name-of';

test('a title is one file, not a folder', () => {
  expect(fileNameOf('Plan 1/2: what?')).toBe('Plan 1-2- what-');
  expect(fileNameOf('Übergröße café')).toBe('Übergröße café');
  expect(fileNameOf(' ')).toBe('Untitled');
});
