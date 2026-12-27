import {
  addProperty,
  DatabaseBlockDataSource,
  deleteView,
  moveViewTo,
  updateCell,
  updateView,
} from '@blocksuite/affine-block-database';
import {
  type DatabaseBlockModel,
  DatabaseBlockSchemaExtension,
  NoteBlockSchemaExtension,
  ParagraphBlockSchemaExtension,
  RootBlockSchemaExtension,
} from '@blocksuite/affine-model';
import {
  createAutoIncrementIdGenerator,
  TestWorkspace,
} from '@blocksuite/store/test';
import { beforeEach, describe, expect, test } from 'vitest';
import { applyUpdate, encodeStateAsUpdate } from 'yjs';

const extensions = [
  RootBlockSchemaExtension,
  NoteBlockSchemaExtension,
  ParagraphBlockSchemaExtension,
  DatabaseBlockSchemaExtension,
];

function device() {
  const workspace = new TestWorkspace({
    id: 'ws',
    idGenerator: createAutoIncrementIdGenerator(),
  });
  workspace.meta.initialize();
  const doc = workspace.createDoc('doc');
  doc.load();
  return doc.getStore({ extensions });
}

type Device = ReturnType<typeof device>;

function send(from: Device, to: Device) {
  applyUpdate(to.doc.spaceDoc, encodeStateAsUpdate(from.doc.spaceDoc));
}

const view = (id: string) => ({ id, name: id, mode: 'table', columns: [] });

describe('a database changed on two devices while both are offline', () => {
  let a: Device;
  let b: Device;
  let databaseId = '';
  let status = '';
  let row = '';

  const db = (store: Device) =>
    store.getModelById(databaseId) as DatabaseBlockModel;
  const source = (store: Device) => new DatabaseBlockDataSource(db(store));
  const sync = () => {
    send(a, b);
    send(b, a);
  };
  const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

  beforeEach(() => {
    a = device();
    b = device();
    const page = a.addBlock('affine:page', {});
    const note = a.addBlock('affine:note', {}, page);
    databaseId = a.addBlock(
      'affine:database',
      { views: [view('one'), view('two')] },
      note
    );
    status = addProperty(db(a), 'end', {
      name: 'Status',
      type: 'select',
      data: { options: [{ id: 'old', value: 'Old', color: 'red' }] },
    });
    row = source(a).rowAdd('end');
    send(a, b);
  });

  test('both fill another cell of a new row', () => {
    updateCell(db(a), row, { columnId: 'text', value: 'from a' });
    updateCell(db(b), row, { columnId: 'number', value: 5 });
    sync();
    for (const store of [a, b]) {
      expect(plain(db(store).props.cells[row])).toEqual({
        text: { columnId: 'text', value: 'from a' },
        number: { columnId: 'number', value: 5 },
      });
    }
  });

  test('both add an option to the same column', () => {
    for (const [store, id] of [
      [a, 'x'],
      [b, 'y'],
    ] as const) {
      const { options } = source(store).propertyDataGet(status) as {
        options: unknown[];
      };
      source(store).propertyDataSet(status, {
        options: [...options, { id, value: id, color: 'blue' }],
      });
    }
    sync();
    for (const store of [a, b]) {
      const { options } = source(store).propertyDataGet(status) as {
        options: { id: string }[];
      };
      expect(new Set(options.map(option => option.id))).toEqual(
        new Set(['old', 'x', 'y'])
      );
      expect(options).toHaveLength(3);
    }
  });

  test('one renames a column, the other one changes its options', () => {
    source(a).propertyNameSet(status, 'State');
    source(b).propertyDataSet(status, { options: [] });
    sync();
    for (const store of [a, b]) {
      expect(plain(db(store).props.columns[0])).toMatchObject({
        name: 'State',
        data: { options: [] },
      });
    }
  });

  test('one changes a view, the other one adds, moves and deletes views', () => {
    updateView(db(a), 'one', () => ({ name: 'renamed' }));
    source(b).viewDataAdd(view('three') as never);
    moveViewTo(db(b), 'three', 'start');
    deleteView(db(b), 'two');
    sync();
    for (const store of [a, b]) {
      expect(db(store).props.views.map(v => [v.id, v.name])).toEqual([
        ['three', 'three'],
        ['one', 'renamed'],
      ]);
    }
  });

  test('two fields of one view', () => {
    updateView(db(a), 'one', () => ({ name: 'renamed' }));
    updateView(
      db(b),
      'one',
      () => ({ columns: [{ id: status, width: 9 }] }) as object
    );
    sync();
    for (const store of [a, b]) {
      expect(plain(db(store).props.views[0])).toMatchObject({
        name: 'renamed',
        columns: [{ id: status, width: 9 }],
      });
    }
  });
});
