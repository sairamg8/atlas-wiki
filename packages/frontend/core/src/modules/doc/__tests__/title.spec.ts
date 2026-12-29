import { expect, test } from 'vitest';

import { setup } from './setup';

test('a title of only spaces counts as no title', () => {
  const { docs } = setup();
  expect(docs.createDoc({ title: '   ' }).title$.value).toBe('');
  expect(docs.createDoc({ title: ' Plan ' }).title$.value).toBe(' Plan ');
});
