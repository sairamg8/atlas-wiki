import { HtmlAdapter, PdfAdapter } from '@blocksuite/affine-shared/adapters';
import type { BlockSnapshot } from '@blocksuite/store';
import { expect, test } from 'vitest';

import { createJob } from '../utils/create-job.js';
import { getProvider } from '../utils/get-provider.js';

const provider = getProvider();

const text = (insert: string) => ({
  '$blocksuite:internal:text$': true,
  delta: [{ insert }],
});

const block = (
  flavour: string,
  props: Record<string, unknown>,
  children: BlockSnapshot[] = []
): BlockSnapshot => ({
  type: 'block',
  id: flavour + JSON.stringify(props).length,
  flavour: `affine:${flavour}`,
  props,
  children,
});

const item = (insert: string, order: number, numberStyle?: 'a' | 'A') =>
  block('list', { type: 'numbered', text: text(insert), order, numberStyle });

const page = block('page', { title: text('Doc') }, [
  block('note', { displayMode: 'both' }, [
    item('one', 1),
    item('two', 1, 'a'),
    item('three', 2, 'a'),
    item('four', 1, 'A'),
  ]),
]);

test('HTML keeps the letters of a list, also on the way back', async () => {
  const adapter = new HtmlAdapter(createJob(), provider);
  const { file } = await adapter.fromBlockSnapshot({ snapshot: page });
  const li = '<li class="affine-list-block-container">';
  expect(file).toContain(
    [
      `<ol class="numbered-list">${li}one</li></ol>`,
      `<ol class="numbered-list" type="a">${li}two</li>${li}three</li></ol>`,
      `<ol class="numbered-list" type="A">${li}four</li></ol>`,
    ].join('')
  );

  const back = await adapter.toBlockSnapshot({ file });
  const lists = back.children.filter(child => child.flavour === 'affine:list');
  expect(lists.map(list => list.props.numberStyle)).toEqual([
    undefined,
    'a',
    'a',
    'A',
  ]);
});

test('a PDF shows the letters of a list', async () => {
  const adapter = new PdfAdapter(createJob(), provider);
  const { content } = await adapter.getDocDefinition([page], undefined);
  const prefixes = (content as any[])
    .map(part => part.table?.body[0][0].text)
    .filter(Boolean);
  expect(prefixes).toEqual(['1. ', 'a. ', 'b. ', 'A. ']);
});
