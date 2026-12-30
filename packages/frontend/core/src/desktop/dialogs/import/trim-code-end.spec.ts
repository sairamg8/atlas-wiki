import 'fake-indexeddb/auto';

import { getStoreManager } from '@affine/core/blocksuite/manager/store';
import { getAFFiNEWorkspaceSchema } from '@affine/core/modules/workspace';
import type { BlockSnapshot } from '@blocksuite/affine/store';
import { TestWorkspace } from '@blocksuite/affine/store/test';
import { expect, test, vi } from 'vitest';

import { ImportCommitService } from './commit-service';

const block = (
  flavour: string,
  props: Record<string, unknown>,
  children: BlockSnapshot[] = []
): BlockSnapshot => ({
  type: 'block',
  id: flavour,
  flavour,
  props,
  children,
});
const text = (insert: string) => ({
  '$blocksuite:internal:text$': true,
  delta: [{ insert }],
});

test('an imported code block has no empty last line', async () => {
  const collection = new TestWorkspace({ id: 'test' });
  collection.meta.initialize();
  const service = new ImportCommitService({
    collection,
    schema: getAFFiNEWorkspaceSchema(),
    extensions: getStoreManager().config.init().value.get('store'),
    logger: { warn: vi.fn() },
  } as never);
  await service.commitBatch({
    blobs: [],
    folders: [],
    warnings: [],
    done: true,
    docs: [
      {
        id: 'doc',
        snapshot: {
          type: 'page',
          meta: { id: 'doc', title: 'Doc', createDate: 0, tags: [] },
          blocks: block('affine:page', { title: text('Doc') }, [
            block('affine:note', {}, [
              block('affine:code', { text: text('a\nb\n'), language: 'js' }),
            ]),
          ]),
        },
      },
    ],
  });
  const code = collection
    .getDoc('doc')
    ?.getStore()
    .getBlocksByFlavour('affine:code')[0];
  expect(code?.model.text?.toString()).toBe('a\nb');
});
