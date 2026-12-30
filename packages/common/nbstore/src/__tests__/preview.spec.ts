import { expect, test } from 'vitest';

import { previewOf } from '../sync/indexer/preview';

test('the preview of a doc has a space between its blocks', () => {
  expect(
    previewOf([
      { flavour: 'affine:page', content: 'Title' },
      { flavour: 'affine:paragraph', content: 'Hello' },
      { flavour: 'affine:paragraph', content: '' },
      { flavour: 'affine:list', content: ['one'] },
      { flavour: 'affine:attachment', content: 'file.pdf' },
      { flavour: 'affine:list', content: 'two' },
    ])
  ).toBe('Hello one two');
});
