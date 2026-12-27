import {
  NoteBlockSchemaExtension,
  ParagraphBlockSchemaExtension,
  RootBlockSchemaExtension,
} from '@blocksuite/affine-model';
import { BlockSelection, type BlockStdScope } from '@blocksuite/std';
import { Text } from '@blocksuite/store';
import {
  createAutoIncrementIdGenerator,
  TestWorkspace,
} from '@blocksuite/store/test';
import { expect, test } from 'vitest';

import { moveBlockConfigs } from '../../../../blocks/note/src/move-block';

/** Blocks A, B and C; runs the action with the whole block `selected`. */
function press(name: 'Move Up' | 'Move Down', selected: 'A' | 'B' | 'C') {
  const collection = new TestWorkspace({
    id: 'test',
    idGenerator: createAutoIncrementIdGenerator(),
  });
  collection.meta.initialize();
  const doc = collection.createDoc('doc');
  doc.load();
  const store = doc.getStore({
    extensions: [
      RootBlockSchemaExtension,
      NoteBlockSchemaExtension,
      ParagraphBlockSchemaExtension,
    ],
  });
  const note = store.addBlock('affine:note', {}, store.addBlock('affine:page'));
  const ids = Object.fromEntries(
    ['A', 'B', 'C'].map(text => [
      text,
      store.addBlock('affine:paragraph', { text: new Text(text) }, note),
    ])
  );
  const std = {
    store,
    view: { getBlock: (id: string) => store.getBlock(id) },
    selection: {
      find: () => null,
      filter: (type: unknown) =>
        type === BlockSelection ? [{ blockId: ids[selected] }] : [],
    },
  } as unknown as BlockStdScope;
  moveBlockConfigs.find(config => config.name === name)?.action(std);
  return store
    .getBlock(note)
    ?.model.children.map(child => String(child.text))
    .join('');
}

test('a selected block moves up and down', () => {
  expect(press('Move Up', 'B')).toBe('BAC');
  expect(press('Move Down', 'B')).toBe('ACB');
});

test('the first block does not move up, the last one not down', () => {
  expect(press('Move Up', 'A')).toBe('ABC');
  expect(press('Move Down', 'C')).toBe('ABC');
});
