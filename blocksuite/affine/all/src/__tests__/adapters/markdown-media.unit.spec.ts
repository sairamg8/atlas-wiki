import { MarkdownTransformer } from '@blocksuite/affine-widget-linked-doc';
import { type BlockSnapshot, Schema } from '@blocksuite/store';
import { TestWorkspace } from '@blocksuite/store/test';
import * as fflate from 'fflate';
import { expect, test } from 'vitest';

import { AffineSchemas } from '../../schemas.js';
import { testStoreExtensions } from '../utils/store.js';

type Text = {
  delta?: { insert: string; attributes?: { link?: string } }[];
};

const show = ({ flavour, props, children }: BlockSnapshot): string => {
  const text = ((props.text as Text)?.delta ?? [])
    .map(({ insert, attributes }) =>
      attributes?.link ? `${insert}(${attributes.link})` : insert
    )
    .join('');
  const kind = flavour.slice('affine:'.length);
  const inner = children.length ? ` [${children.map(show).join(', ')}]` : '';
  return [kind, text].filter(Boolean).join(': ') + inner;
};

async function read(markdown: string) {
  const collection = new TestWorkspace();
  collection.storeExtensions = testStoreExtensions;
  collection.meta.initialize();
  const { batch } = await MarkdownTransformer.planMarkdownZip({
    collection,
    schema: new Schema().register(AffineSchemas),
    extensions: testStoreExtensions,
    imported: new Blob([
      fflate
        .zipSync({
          'Note.md': fflate.strToU8(markdown),
          'pic.png': fflate.strToU8('picture'),
        })
        .slice(),
    ]),
  });
  return batch.docs[0].snapshot.blocks.children
    .filter(({ flavour }) => flavour === 'affine:note')
    .flatMap(({ children }) => children.map(show));
}

test.each([
  [
    'a picture has no empty line above it',
    'a\n\n![](pic.png)\n\nb',
    ['paragraph: a', 'image', 'paragraph: b'],
  ],
  [
    'a picture in a list',
    '- one ![](pic.png)\n  - in ![](pic.png)\n- two',
    ['list: one  [image, list: in  [image]]', 'list: two'],
  ],
  [
    'a picture in a table',
    '| A |\n|---|\n| ![](pic.png) |\n\nb',
    ['table', 'image', 'paragraph: b'],
  ],
  [
    'code, a table and a picture in a quote',
    '> q ![](pic.png)\n> ```js\n> run\n>\n> more\n> ```\n> | A | B |\n> |---|---|\n> | c | d |',
    ['paragraph: q \nrun\n\nmore\nA | B\nc | d', 'image'],
  ],
  [
    'links and pictures with their address elsewhere',
    '[one][1], [two] and [none][3]\n\n![][2]\n\n[1]: https://e.com\n[two]: https://t.com\n[2]: pic.png',
    [
      'paragraph: one(https://e.com), two(https://t.com) and [none][3]',
      'image',
    ],
  ],
  [
    'media tags, but no other HTML',
    '<img src="pic.png" width="200">\n\na <video controls src="https://e.com/v.mp4"></video>\n\n<p><img src="pic.png"></p>',
    [
      'image',
      'paragraph: a v.mp4(https://e.com/v.mp4)',
      'code: <p><img src="pic.png"></p>',
    ],
  ],
])('Markdown keeps %s', async (_, markdown, blocks) => {
  expect(await read(markdown)).toEqual(blocks);
});
