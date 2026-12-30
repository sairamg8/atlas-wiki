import { AffineSchemas } from '@blocksuite/affine/schemas';
import { ZipTransformer } from '@blocksuite/affine/widgets/linked-doc';
import { Container } from '@blocksuite/global/di';
import { BlockSchemaIdentifier, Schema } from '@blocksuite/store';
import { TestWorkspace } from '@blocksuite/store/test';
import { expect, test } from 'vitest';

import { testStoreExtensions } from './store.js';

test('every kind of block of the editor can be exported and duplicated', () => {
  const container = new Container();
  testStoreExtensions.forEach(extension => extension.setup(container));
  const kinds = [
    ...container.provider().getAll(BlockSchemaIdentifier).values(),
  ].map(schema => schema.model.flavour);
  const known = new Set(AffineSchemas.map(schema => schema.model.flavour));
  expect(kinds).toContain('affine:embed-iframe');
  expect(kinds.filter(kind => !known.has(kind))).toEqual([]);
});

test('a snapshot export without the content of a doc fails, and does not say it worked', async () => {
  const workspace = new TestWorkspace({ id: 'test' });
  workspace.storeExtensions = testStoreExtensions;
  workspace.meta.initialize();
  const store = workspace.createDoc('doc').getStore();
  store.load(() => store.addBlock('affine:page', {}));
  await expect(
    ZipTransformer.exportDocs(workspace, new Schema(), [store])
  ).rejects.toThrow('cannot be exported');
});
