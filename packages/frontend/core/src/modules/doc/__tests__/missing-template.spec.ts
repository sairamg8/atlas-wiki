import { expect, test } from 'vitest';

import { setup } from './setup';

test('New page gives an empty page when its template was deleted for good', async () => {
  const { docs, docCollection } = setup();
  const template = docs.createDoc({ title: 'Template' });
  docCollection.removeDoc(template.id);

  const id = await docs.duplicateFromTemplate(template.id);

  expect(docs.list.docs$.value.map(doc => doc.id)).toEqual([id]);
});

test('New page gives an empty page when its template is in Trash', async () => {
  const { docs } = setup();
  const template = docs.createDoc({ title: 'Template' });
  await template.moveToTrash();

  const id = await docs.duplicateFromTemplate(template.id);

  expect(docs.list.doc$(id).value?.title$.value).toBe('');
});
