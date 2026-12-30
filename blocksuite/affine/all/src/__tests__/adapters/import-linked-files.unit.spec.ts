import {
  BearTransformer,
  MarkdownTransformer,
  ObsidianTransformer,
} from '@blocksuite/affine-widget-linked-doc';
import {
  type BlockSnapshot,
  type DocSnapshot,
  Schema,
} from '@blocksuite/store';
import { TestWorkspace } from '@blocksuite/store/test';
import * as fflate from 'fflate';
import { expect, test } from 'vitest';

import { AffineSchemas } from '../../schemas.js';
import { testStoreExtensions } from '../utils/store.js';

const setup = () => {
  const collection = new TestWorkspace();
  collection.storeExtensions = testStoreExtensions;
  collection.meta.initialize();
  return {
    collection,
    schema: new Schema().register(AffineSchemas),
    extensions: testStoreExtensions,
  };
};

const archive = (files: Record<string, string>) =>
  new Blob([
    fflate
      .zipSync(
        Object.fromEntries(
          Object.entries(files).map(([name, text]) => [
            name,
            fflate.strToU8(text),
          ])
        )
      )
      .slice(),
  ]);

/** Every block of the note in one line: its text (with links), or its file. */
const lines = (blocks: BlockSnapshot[]): string[] =>
  blocks.flatMap(({ flavour, props, children }) => {
    const { delta = [] } = (props.text ?? {}) as {
      delta?: { insert: string; attributes?: { link?: string } }[];
    };
    const text = delta
      .map(({ insert, attributes }) =>
        attributes?.link ? `${insert} -> ${attributes.link}` : insert
      )
      .join('');
    const file = `${props.name} (${props.type}, ${props.size})`;
    return [
      `${flavour.slice('affine:'.length)}: ${flavour === 'affine:attachment' ? file : text}`,
      ...lines(children),
    ];
  });

const read = (snapshot?: DocSnapshot) =>
  lines(
    snapshot?.blocks.children.find(({ flavour }) => flavour === 'affine:note')
      ?.children ?? []
  );

async function markdown(files: Record<string, string>) {
  const { batch } = await MarkdownTransformer.planMarkdownZip({
    ...setup(),
    imported: archive(files),
  });
  return batch.docs[0]?.snapshot;
}

test('Markdown: a linked file of the archive is an attachment', async () => {
  const snapshot = await markdown({
    'Note.md': [
      '[Plan 2.pdf](assets/x1.pdf)',
      'See [the numbers](my%20data.csv#a) and [web](https://e.com/a.csv), [lost](no.csv)',
      '- [x1.pdf](./assets/x1.pdf)',
      '| A |\n|---|\n| [cell](my%20data.csv) |',
      '> [!NOTE]\n> In [here](my%20data.csv)',
      '[x1.pdf](assets/x1.pdf) [Other](Other.md)',
    ].join('\n\n'),
    'Other.md': 'Other',
    'assets/x1.pdf': 'pdf',
    'my data.csv': 'a,b',
  });
  expect(read(snapshot)).toEqual([
    'attachment: Plan 2.pdf (application/pdf, 3)',
    'paragraph: See the numbers and web -> https://e.com/a.csv, lost -> no.csv',
    'attachment: my data.csv (text/csv, 3)',
    'list: x1.pdf',
    'attachment: x1.pdf (application/pdf, 3)',
    'table: ',
    'attachment: my data.csv (text/csv, 3)',
    'callout: ',
    'paragraph: In here',
    'attachment: my data.csv (text/csv, 3)',
    'paragraph: x1.pdf  ',
    'attachment: x1.pdf (application/pdf, 3)',
  ]);
});

test('Obsidian: a link to a file, by its name or its path, is an attachment', async () => {
  const file = (path: string, text: string) =>
    Object.defineProperty(new File([text], path), 'webkitRelativePath', {
      value: `vault/${path}`,
    });
  const { batch } = await ObsidianTransformer.planObsidianVault({
    ...setup(),
    importedFiles: [
      file(
        'Note.md',
        '[[Plan.pdf]]\n\nThe [[Plan.pdf|plan]] and [it](files/Plan.pdf), [[Nothing]]'
      ),
      file('files/Plan.pdf', 'pdf'),
    ],
  });
  expect(read(batch.docs[0]?.snapshot)).toEqual([
    'attachment: Plan.pdf (application/pdf, 3)',
    'paragraph: The plan and it, [[Nothing]]',
    'attachment: Plan.pdf (application/pdf, 3)',
  ]);
});

test('Bear: a file in a note is an attachment', async () => {
  const { batch } = await BearTransformer.planBearBackup({
    ...setup(),
    imported: archive({
      'b/One.textbundle/text.md':
        '# One\n\n[Plan 2.pdf](assets/Plan%202.pdf)<!-- {"embed":"true"} -->',
      'b/One.textbundle/assets/Plan 2.pdf': 'pdf',
    }),
  });
  expect(read(batch.docs[0]?.snapshot)).toContain(
    'attachment: Plan 2.pdf (application/pdf, 3)'
  );
});

test('a folder in the archive is not a file', async () => {
  const { batch } = await MarkdownTransformer.planMarkdownZip({
    ...setup(),
    imported: archive({ 'files/': '', 'Note.md': 'Hi' }),
  });
  expect(batch.blobs).toEqual([]);
});
