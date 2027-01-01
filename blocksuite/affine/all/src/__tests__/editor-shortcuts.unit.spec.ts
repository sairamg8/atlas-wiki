import {
  type ListBlockModel,
  ListBlockSchemaExtension,
  NoteBlockSchemaExtension,
  ParagraphBlockSchemaExtension,
  RootBlockSchemaExtension,
} from '@blocksuite/affine-model';
import { getNumberPrefix } from '@blocksuite/affine-shared/utils';
import { Container } from '@blocksuite/global/di';
import { type BlockStdScope, CommandManager } from '@blocksuite/std';
import { Text } from '@blocksuite/store';
import { TestWorkspace } from '@blocksuite/store/test';
import { expect, test, vi } from 'vitest';

import { splitListCommand } from '../../../blocks/list/src/commands/split-list.js';
import { ListMarkdownExtension } from '../../../blocks/list/src/markdown.js';
import { updateBlockType } from '../../../blocks/note/src/commands/block-type.js';
import { toggleCode } from '../../../inlines/preset/src/command/text-style.js';
import { textFormatKeymap } from '../../../inlines/preset/src/keymap/format.js';

test('both inline code shortcuts consume the event before window shortcuts', () => {
  const pipe = vi.fn(() => ({ run: vi.fn() }));
  const store = { readonly: false };
  const std = { store, command: { chain: () => ({ pipe }) } };
  const keys = textFormatKeymap({
    store,
    host: { std },
  } as unknown as BlockStdScope);
  const raw = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
  const ctx = { get: () => ({ raw }) } as never;

  for (const key of ['Mod-shift-c', 'Mod-e']) {
    expect(keys[key](ctx)).toBe(true);
    expect(pipe).toHaveBeenLastCalledWith(toggleCode);
  }
  store.readonly = true;
  keys['Mod-shift-c'](ctx);
  expect(pipe).toHaveBeenCalledTimes(2);
  expect(raw.preventDefault).toHaveBeenCalledTimes(2);
  expect(raw.stopPropagation).toHaveBeenCalledTimes(2);
});

function listEditor() {
  const workspace = new TestWorkspace({ id: 'shortcuts' });
  workspace.meta.initialize();
  const doc = workspace.createDoc('doc');
  doc.load();
  const store = doc.getStore({
    extensions: [
      RootBlockSchemaExtension,
      NoteBlockSchemaExtension,
      ParagraphBlockSchemaExtension,
      ListBlockSchemaExtension,
    ],
  });
  const note = store.addBlock('affine:note', {}, store.addBlock('affine:page'));
  const selection = {
    setGroup: vi.fn(),
    create: vi.fn(),
    find: () => null,
    filter: () => [],
  };
  const richText = {
    inlineEditor: {
      slots: { renderComplete: { subscribe: () => ({ unsubscribe() {} }) } },
    },
  };
  const std = {
    store,
    host: { store, selection, updateComplete: Promise.resolve() },
    view: { getBlock: () => ({ querySelector: () => richText }) },
    event: {},
    selection,
  } as unknown as BlockStdScope;
  Object.assign(std, { command: new CommandManager(std) });
  const container = new Container();
  ListMarkdownExtension.setup(container);
  const matcher = container.provider().get(ListMarkdownExtension.identifier);
  const last = () =>
    store.getBlock(note)!.model.children.at(-1) as ListBlockModel;

  function type(prefixText: string, bullet = false) {
    const text = new Text(prefixText + 'item');
    const id = bullet
      ? store.addBlock('affine:list', { type: 'bulleted', text }, note)
      : store.addBlock('affine:paragraph', { text }, note);
    const model = store.getBlock(id)!.model;
    matcher.action({
      inlineEditor: {
        yTextString: model.text!.toString(),
        rootElement: { closest: () => ({ std, store, model }) },
        deleteText: ({ index, length }: { index: number; length: number }) =>
          model.text!.delete(index, length),
      },
      prefixText,
      pattern: matcher.pattern,
      inlineRange: { index: prefixText.length, length: 0 },
    } as never);
    expect(last().text!.toString()).toBe('item');
    return last();
  }
  return { type, std, last };
}

test('letter lists continue on Enter and keep separate numbering', () => {
  const { type, std, last } = listEditor();
  const decimal = type('4. ');
  const lower = type('a. ');
  expect(lower.props).toMatchObject({ numberStyle: 'a', order: 1 });
  splitListCommand({ std, blockId: lower.id, inlineIndex: 4 }, () => {});
  expect(last().props).toMatchObject({ numberStyle: 'a', order: 2 });
  expect(type('A. ').props).toMatchObject({ numberStyle: 'A', order: 1 });
  expect(type('1. ').props.order).toBe(1);
  expect(decimal.props.order).toBe(4);
  expect(getNumberPrefix(2, 0, 'a')).toBe('b.');
  expect(getNumberPrefix(27, 0, 'A')).toBe('AA.');
  expect(getNumberPrefix(2, 0)).toBe('2.');
});

test('a list type from a menu ends the letters, and undo brings them back', () => {
  const { type, std } = listEditor();
  const items = [type('a. '), type('a. '), type('a. ')];
  const turnInto = (listType: string, models: ListBlockModel[]) =>
    updateBlockType(
      {
        std,
        flavour: 'affine:list',
        props: { type: listType },
        selectedBlocks: models.map(model => ({ model, store: std.store })),
      } as never,
      () => {}
    );
  const shown = () =>
    items.map(({ props }) => [props.type, props.numberStyle, props.order]);

  turnInto('numbered', items);
  expect(shown()).toEqual([
    ['numbered', undefined, 1],
    ['numbered', undefined, 2],
    ['numbered', undefined, 3],
  ]);
  std.store.undo();
  expect(shown()).toEqual([
    ['numbered', 'a', 1],
    ['numbered', 'a', 2],
    ['numbered', 'a', 3],
  ]);

  const letter = type('A. ');
  turnInto('todo', [letter]);
  turnInto('numbered', [letter]);
  expect(letter.props.numberStyle).toBeUndefined();
});

test('checklist markers preserve the text and check state', () => {
  const { type } = listEditor();
  for (const marker of ['[] ', '[ ] ', '[X] ', '[x] ']) {
    for (const bullet of [false, true]) {
      expect(type(marker, bullet).props).toMatchObject({
        type: 'todo',
        checked: /x/i.test(marker),
      });
    }
  }
});
