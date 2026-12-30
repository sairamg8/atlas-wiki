import {
  BearTransformer,
  HtmlTransformer,
  MarkdownTransformer,
  NotionHtmlTransformer,
  ObsidianTransformer,
} from '@blocksuite/affine-widget-linked-doc';
import { type BlockSnapshot, Schema } from '@blocksuite/store';
import { TestWorkspace } from '@blocksuite/store/test';
import * as fflate from 'fflate';
import { expect, test } from 'vitest';

import { AffineSchemas } from '../../schemas.js';
import { testStoreExtensions } from '../utils/store.js';

const zip = (files: Record<string, string | Uint8Array>) =>
  fflate.zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, content]) => [
        name,
        typeof content === 'string' ? fflate.strToU8(content) : content,
      ])
    )
  );

const options = (files: Record<string, string | Uint8Array>) => {
  const collection = new TestWorkspace();
  collection.storeExtensions = testStoreExtensions;
  collection.meta.initialize();
  return {
    collection,
    schema: new Schema().register(AffineSchemas),
    imported: new Blob([zip(files).slice()]),
    extensions: testStoreExtensions,
  };
};

const page = (title: string, body: string, icon = '') =>
  `<html><head><title>${title}</title></head><body><article class="page sans"><header>${icon}<h1 class="page-title">${title}</h1></header><div class="page-body">${body}</div></article></body></html>`;

const blocksOf = (snapshot: { blocks: BlockSnapshot }) =>
  snapshot.blocks.children.find(({ flavour }) => flavour === 'affine:note')
    ?.children ?? [];

const TRIP = 'Trip 1f2e3d4c5b6a79880011223344556677';
const PACKING = 'Packing aabbccddeeff00112233445566778899';
const packingLink = `<a href="${encodeURI(`${TRIP}/${PACKING}.html`)}">Packing</a>`;

async function importTrip(body: string, title = 'Trip', icon = '') {
  // Notion packs an export into parts: an archive within the archive.
  const part = zip({
    [`${TRIP}.html`]: page(title, body, icon),
    [`${TRIP}/${PACKING}.html`]: page('Packing', '<p id="a">List</p>'),
  });
  const { batch } = await NotionHtmlTransformer.planNotionHtmlZip(
    options({ 'Part-1.zip': part })
  );
  const docs = batch.docs.map(({ id, snapshot }) => ({
    id,
    title: snapshot.meta.title,
    blocks: blocksOf(snapshot),
  }));
  return { batch, docs, trip: docs.find(doc => doc.title === title) };
}

test('Notion: a page within a page is a link to that page, once', async () => {
  const { docs, trip } = await importTrip(
    `${packingLink}<ul id="b" class="bulleted_list"><li id="c">See ${packingLink}</li></ul>`
  );
  const pageId = docs.find(doc => doc.title === 'Packing')?.id;
  const reference = { type: 'LinkedPage', pageId };
  expect(
    trip?.blocks.map(({ flavour, props, children }) => [
      flavour,
      (props.text as { delta: unknown }).delta,
      children.length,
    ])
  ).toEqual([
    ['affine:paragraph', [{ insert: ' ', attributes: { reference } }], 0],
    [
      'affine:list',
      [{ insert: 'See ' }, { insert: ' ', attributes: { reference } }],
      0,
    ],
  ]);
});

test('Notion: the spaces around bold words and links stay', async () => {
  const { trip } = await importTrip(
    `<p id="b"> Hello <strong>bold</strong> and <em>italic </em> ${packingLink} <br/> end </p>`
  );
  const [{ props }] = trip?.blocks ?? [];
  const { delta } = props.text as { delta: { insert: string }[] };
  expect(delta.map(({ insert }) => insert)).toEqual([
    'Hello ',
    'bold',
    ' and ',
    'italic ',
    ' ',
    '\nend',
  ]);
});

test('Notion: a table keeps its headers, on top and at the side', async () => {
  const { trip } = await importTrip(
    '<table id="b" class="simple-table"><thead><tr id="c"><th>Name</th><th>Count</th></tr></thead><tbody><tr id="d"><th>Ada</th><td>3</td></tr></tbody></table>'
  );
  expect(trip?.blocks.map(({ flavour }) => flavour)).toEqual(['affine:table']);
  const cells = trip?.blocks[0].props.cells as Record<
    string,
    { text: { delta: { insert: string }[] } }
  >;
  expect(Object.values(cells).map(({ text }) => text.delta[0].insert)).toEqual([
    'Name',
    'Count',
    'Ada',
    '3',
  ]);
});

test('Obsidian: a note has its title in the lists and in the note', async () => {
  const file = new File(['Text'], 'Home.md');
  Object.defineProperty(file, 'webkitRelativePath', { value: 'vault/Home.md' });
  const { batch } = await ObsidianTransformer.planObsidianVault({
    ...options({}),
    importedFiles: [file],
  });
  const [{ meta, snapshot }] = batch.docs;
  expect(meta?.title).toBe('Home');
  expect(snapshot.blocks.props.title).toMatchObject({
    delta: [{ insert: 'Home' }],
  });
});

test('Notion: a code block keeps its language', async () => {
  const code = (language: string) =>
    `<pre id="b" class="code"><code class="language-${language}">a</code></pre>`;
  const { trip } = await importTrip(code('JavaScript') + code('Plain Text'));
  expect(trip?.blocks.map(({ props }) => props.language)).toEqual([
    'javascript',
    'Plain Text',
  ]);
});

test('Notion: the icon of the page, not of a callout or a number in the title', async () => {
  const callout =
    '<figure class="callout" id="b"><div><span class="icon">💡</span></div><div>Tip</div></figure>';
  const icons = async (title: string, icon?: string) => {
    const { batch } = await importTrip(callout, title, icon);
    return batch.folders?.map(folder => [folder.name, folder.icon]);
  };
  expect(await icons('2026 plans')).toEqual([
    ['Trip', undefined],
    ['Packing', undefined],
  ]);
  expect(
    await icons(
      'Trip',
      '<div class="page-header-icon undefined"><span class="icon">🎒</span></div>'
    )
  ).toEqual([
    ['Trip', { type: 'emoji', unicode: '🎒' }],
    ['Packing', undefined],
  ]);
});

test('Markdown: an image keeps the caption that our export wrote', async () => {
  const { batch } = await MarkdownTransformer.planMarkdownZip(
    options({
      'Doc.md': '![red.png](assets/red.png "A caption")',
      'assets/red.png': new Uint8Array([1, 2, 3]),
    })
  );
  const image = blocksOf(batch.docs[0].snapshot).find(
    ({ flavour }) => flavour === 'affine:image'
  );
  expect(image?.props.caption).toBe('A caption');
});

test('Bear: tags below the title, two on a line, and links between notes', async () => {
  const { batch } = await BearTransformer.planBearBackup(
    options({
      'One.textbundle/text.md':
        '# One\n#work/plans #idea\n#two words#\n\nSee [[Two]] and [[No such]].',
      'Two.textbundle/text.md': '# Two\n\nText',
    })
  );
  const [one, two] = batch.docs;
  expect(batch.tags).toEqual(
    ['work/plans', 'idea', 'two words'].map(name =>
      expect.objectContaining({ name, docIds: [one.id] })
    )
  );
  const line = blocksOf(one.snapshot).at(-1)?.props.text as {
    delta: { insert: string; attributes?: { reference?: unknown } }[];
  };
  expect(line.delta.map(({ insert }) => insert).join('')).toBe(
    'See   and [[No such]].'
  );
  expect(line.delta[1].attributes?.reference).toEqual({
    type: 'LinkedPage',
    pageId: two.id,
  });
  expect(blocksOf(one.snapshot)).toHaveLength(2);
});

test('the app can draw while it reads a long import', async () => {
  let drawn = 0;
  const timer = setInterval(() => drawn++);
  await MarkdownTransformer.planMarkdownZip(
    options(
      Object.fromEntries(
        Array.from({ length: 100 }, (_, i) => [`${i}.md`, `# Note ${i}`])
      )
    )
  );
  clearInterval(timer);
  expect(drawn).toBeGreaterThanOrEqual(4);
});

test('Markdown: a callout keeps the code, the table and the picture in it, in order', async () => {
  const { batch } = await MarkdownTransformer.planMarkdownZip(
    options({
      'Note.md': [
        '> [!WARNING]',
        '> Run **this** [first](https://e.com):',
        '> ```sh\n> ls\n> ```',
        '> - and then',
        '>',
        '> | A |\n> |---|\n> | b |',
        '>',
        '> > [!TIP]\n> > Inner',
        '>',
        '> ![](pic.png)',
        '>',
        '> End',
      ].join('\n'),
      'pic.png': 'picture',
    })
  );
  const textOf = ({ props }: BlockSnapshot) =>
    ((props.text as { delta?: { insert: string }[] })?.delta ?? [])
      .map(({ insert }) => insert)
      .join('');
  expect(
    blocksOf(batch.docs[0].snapshot).map(block => [
      block.flavour.slice('affine:'.length),
      block.children.map(textOf).join(' | ') || textOf(block),
    ])
  ).toEqual([
    ['callout', 'Run this first:'],
    ['code', 'ls'],
    ['callout', 'and then'],
    ['table', ''],
    ['callout', 'Inner'],
    ['image', ''],
    ['callout', 'End'],
  ]);
});

test('Notion and HTML: a link to a mail address stays', async () => {
  const mail = { insert: 'Ada', attributes: { link: 'mailto:ada@e.com' } };
  const link = '<a href="mailto:ada@e.com">Ada</a>';

  const { trip } = await importTrip(`<p id="b">Ask ${link}</p>`);
  expect(trip?.blocks[0].props.text).toMatchObject({
    delta: [{ insert: 'Ask ' }, mail],
  });

  const { collection, schema, extensions } = options({});
  const id = await HtmlTransformer.importHTMLToDoc({
    collection,
    schema,
    extensions,
    html: `<html><body><p>Hi</p><p>Ask ${link}</p></body></html>`,
  });
  const store = collection.getDoc(id!)!.getStore({ id: id! });
  const texts = store
    .getBlocksByFlavour('affine:paragraph')
    .map(({ model }) => model.text?.toDelta());
  expect(texts).toContainEqual([{ insert: 'Ask ' }, mail]);
});
