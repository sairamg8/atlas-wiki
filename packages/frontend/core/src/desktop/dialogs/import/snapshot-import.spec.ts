// @vitest-environment happy-dom
import 'fake-indexeddb/auto';

import { getStoreManager } from '@affine/core/blocksuite/manager/store';
import { TestWorkspace } from '@blocksuite/affine/store/test';
import { createAssetsArchive } from '@blocksuite/affine/widgets/linked-doc';
import { expect, test, vi } from 'vitest';

import { importSnapshotZip } from './snapshot-import';

const text = (insert: string) => ({
  '$blocksuite:internal:text$': true,
  delta: [{ insert }],
});
const block = (
  id: string,
  flavour: string,
  props: object = {},
  children: object[] = []
) => ({ type: 'block', id, flavour, props, children });

const page = (title: string, inSurface: object[], inNote: object[] = []) => ({
  type: 'page',
  meta: { id: title, title, createDate: 0, tags: [] },
  blocks: block('page', 'affine:page', { title: text(title) }, [
    block('surface', 'affine:surface', { elements: {} }, inSurface),
    block('note', 'affine:note', {}, inNote),
  ]),
});
const frame = (id: string) =>
  block(id, 'affine:frame', {
    title: text(id),
    xywh: '[0,0,9,9]',
    index: 'a1',
  });
/** A chat saved by AFFiNE, a block type this app does not have. */
const chat = block('chat', 'affine:embed-ai-chat', { xywh: '[0,0,1,1]' });

async function importZip(files: Record<string, string>) {
  const collection = new TestWorkspace({ id: 'ws' });
  collection.meta.initialize();
  collection.storeExtensions = getStoreManager()
    .config.init()
    .value.get('store');
  const zip = await createAssetsArchive(new Map(), []);
  for (const [name, data] of Object.entries(files)) await zip.file(name, data);
  const result = await importSnapshotZip(collection, await zip.generate());
  const blocks = (docId: string, flavour: string) =>
    collection
      .getDoc(docId)
      ?.getStore()
      .getAllModels()
      .filter(model => model.flavour === flavour).length;
  return { ...result, collection, blocks };
}

test('leaves out only the block it does not know', async () => {
  const { docIds, warnings, blocks } = await importZip({
    'Plan.snapshot.json': JSON.stringify(
      page('Plan', [frame('one'), chat, frame('two')])
    ),
  });
  expect(warnings).toEqual([]);
  expect(docIds).toHaveLength(1);
  expect(blocks(docIds[0], 'affine:frame')).toBe(2);
});

test('imports the other docs and says which one failed, and why', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { docIds, warnings, collection } = await importZip({
    'Good.snapshot.json': JSON.stringify(page('Good', [])),
    'Broken.snapshot.json': '{ "type": ',
    'Empty.snapshot.json': JSON.stringify({ type: 'page' }),
    // A paragraph cannot stand on the canvas.
    'Half.snapshot.json': JSON.stringify(
      page('Half', [block('p', 'affine:paragraph', { type: 'text' })])
    ),
  });
  expect(docIds).toHaveLength(1);
  expect(collection.getDoc(docIds[0])?.meta?.title).toBe('Good');
  expect(warnings.map(({ code, sourcePath }) => [sourcePath, code])).toEqual(
    expect.arrayContaining([
      ['Broken.snapshot.json', 'skipped_doc'],
      ['Empty.snapshot.json', 'skipped_doc'],
      ['Half.snapshot.json', 'partial_doc'],
    ])
  );
  expect(warnings).toHaveLength(3);
  const messageOf = (path: string) =>
    warnings.find(warning => warning.sourcePath === path)?.message;
  expect(messageOf('Broken.snapshot.json')).toMatch(/JSON/);
  expect(messageOf('Half.snapshot.json')).toMatch(
    /^Only a part of "Half" was imported: .*affine:paragraph/s
  );
});

test('tells a canvas from a page: it has no note that a page shows', async () => {
  const canvas = page('Sketch', [frame('one')]);
  const [, note] = canvas.blocks.children as { props: object }[];
  note.props = { displayMode: 'edgeless' };
  const { docIds, canvasIds, collection } = await importZip({
    'Sketch.snapshot.json': JSON.stringify(canvas),
    'Plan.snapshot.json': JSON.stringify(page('Plan', [frame('one')])),
  });
  expect(docIds).toHaveLength(2);
  expect(canvasIds.map(id => collection.getDoc(id)?.meta?.title)).toEqual([
    'Sketch',
  ]);
});
