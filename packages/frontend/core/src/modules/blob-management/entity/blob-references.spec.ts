// @vitest-environment happy-dom
import 'fake-indexeddb/auto';

import { filePropertyModelConfig } from '@affine/core/blocksuite/database-block/properties/file/define';
import { getStoreManager } from '@affine/core/blocksuite/manager/store';
import {
  addProperty,
  deleteRows,
  updateCell,
} from '@blocksuite/affine/blocks/database';
import type { DatabaseBlockModel } from '@blocksuite/affine/model';
import { type Store, Text } from '@blocksuite/affine/store';
import { TestWorkspace } from '@blocksuite/affine/store/test';
import { Framework } from '@toeverything/infra';
import { expect, test } from 'vitest';
import { Doc as YDoc, encodeStateAsUpdate } from 'yjs';

import { WorkspaceService } from '../../workspace';
import { WorkspaceFlavoursService } from '../../workspace/services/flavours';
import { UnusedBlobs } from './unused-blobs';

/** Keys as the app makes them: a SHA-256 hash in base64. */
const keyOf = (name: string) => `${name.padEnd(43, '_')}=`;
const file = (name: string) => ({
  [keyOf(name)]: { id: keyOf(name), name: `${name}.pdf`, order: 'a0' },
});

/** A real note, filled by `build`, as the storage returns it. */
function note(build: (store: Store, noteId: string) => void) {
  const collection = new TestWorkspace({ id: 'ws' });
  collection.meta.initialize();
  const doc = collection.createDoc('note');
  doc.load();
  const store = doc.getStore({
    extensions: getStoreManager().config.init().value.get('store'),
  });
  const page = store.addBlock('affine:page', { title: new Text('Trip') });
  store.addBlock('affine:surface', {}, page);
  build(store, store.addBlock('affine:note', {}, page));
  return encodeStateAsUpdate(doc.spaceDoc);
}

/** A table with one row and an Attachment column. */
function table(store: Store, noteId: string) {
  const id = store.addBlock(
    'affine:database',
    { columns: [], titleColumn: 'Title' },
    noteId
  );
  const row = store.addBlock('affine:paragraph', { text: new Text('row') }, id);
  const model = store.getModelById(id) as DatabaseBlockModel;
  const columnId = addProperty(
    model,
    'end',
    filePropertyModelConfig.create('Files')
  );
  return {
    model,
    row,
    setFiles: (value: object) => updateCell(model, row, { columnId, value }),
  };
}

const image = (store: Store, noteId: string, name: string) =>
  store.addBlock('affine:image', { sourceId: keyOf(name) }, noteId);

async function unused(names: string[], docs: Record<string, Uint8Array>) {
  const framework = new Framework();
  framework
    .service(WorkspaceFlavoursService, {
      flavours$: {
        value: [
          {
            flavour: 'local',
            listManageableBlobs: async () =>
              names.map(name => ({ key: keyOf(name) })),
          },
        ],
      },
    } as unknown as WorkspaceFlavoursService)
    .service(WorkspaceService, {
      workspace: {
        id: 'ws',
        flavour: 'local',
        engine: {
          usesWorkspaceState: false,
          doc: {
            waitForSynced: async () => {},
            storage: {
              getDocTimestamps: async () =>
                Object.fromEntries(
                  Object.keys(docs).map(id => [id, new Date(1)])
                ),
              getDoc: async (docId: string) => ({ docId, bin: docs[docId] }),
            },
          },
        },
      },
    } as unknown as WorkspaceService)
    .entity(UnusedBlobs, [WorkspaceFlavoursService, WorkspaceService]);
  const entity = framework.provider().createEntity(UnusedBlobs);
  const blobs = await entity.getUnusedBlobs();
  return names.filter(name => blobs.some(blob => blob.key === keyOf(name)));
}

test('keeps files in the Attachment column of a table', async () => {
  const bin = note((store, noteId) => {
    table(store, noteId).setFiles({ ...file('one'), ...file('two') });
    image(store, noteId, 'photo');
  });
  expect(
    await unused(['one', 'two', 'photo', 'orphan'], { note: bin })
  ).toEqual(['orphan']);
});

test('keeps files that a link, the canvas or a workspace table points to', async () => {
  const bin = note((store, noteId) => {
    const text = new Text([
      { insert: 'see ' },
      { insert: 'this', attributes: { link: `blob:${keyOf('linked')}` } },
    ] as never);
    store.addBlock('affine:paragraph', { text }, noteId);
    const surface = store.getModelsByFlavour('affine:surface')[0] as any;
    surface.addElement({
      type: 'shape',
      xywh: '[0,0,10,10]',
      text: keyOf('canvas'),
    });
  });
  const rows = new YDoc();
  rows.getMap('note').set('icon', { type: 'image', blob: keyOf('icon') });
  expect(
    await unused(['linked', 'canvas', 'icon', 'orphan'], {
      note: bin,
      db$docProperties: encodeStateAsUpdate(rows),
    })
  ).toEqual(['orphan']);
});

test('still finds files that were removed from a note', async () => {
  const bin = note((store, noteId) => {
    const first = table(store, noteId);
    first.setFiles({ ...file('removed'), ...file('kept') });
    first.setFiles(file('kept'));
    const second = table(store, noteId);
    second.setFiles(file('row'));
    deleteRows(second.model, [second.row]);
    const id = image(store, noteId, 'old');
    store.updateBlock(id, { sourceId: keyOf('new') });
    store.deleteBlock(image(store, noteId, 'deleted'));
  });
  expect(
    await unused(['removed', 'kept', 'row', 'old', 'new', 'deleted'], {
      note: bin,
    })
  ).toEqual(['removed', 'row', 'old', 'deleted']);
});
