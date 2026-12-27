import { MarkdownCopyTextAdapter } from '@blocksuite/affine/foundation/clipboard';
import { DefaultTheme } from '@blocksuite/affine-model';
import { copyMiddleware } from '@blocksuite/affine-shared/adapters';
import type { BlockStdScope } from '@blocksuite/std';
import type { BlockSnapshot, SliceSnapshot } from '@blocksuite/store';
import { describe, expect, test } from 'vitest';

import { createJob } from '../utils/create-job.js';
import { getProvider } from '../utils/get-provider.js';

const provider = getProvider();

const text = (insert: string, attributes?: Record<string, unknown>) => ({
  '$blocksuite:internal:text$': true,
  delta: [attributes ? { insert, attributes } : { insert }],
});

const block = (
  id: string,
  flavour: string,
  props: Record<string, unknown>
): BlockSnapshot => ({ type: 'block', id, flavour, props, children: [] });

const sliceOf = (children: BlockSnapshot[]): SliceSnapshot => ({
  type: 'slice',
  content: [
    {
      type: 'block',
      id: 'note',
      flavour: 'affine:note',
      props: {
        xywh: '[0,0,800,95]',
        background: DefaultTheme.noteBackgrounColor,
        index: 'a0',
        hidden: false,
        displayMode: 'both',
      },
      children,
    },
  ],
  workspaceId: '',
  pageId: '',
});

/** Atlas: copy puts Markdown in text/plain (foundation/src/clipboard.ts). */
describe('MarkdownCopyTextAdapter (copy as Markdown)', () => {
  test('keeps headings, list numbers, bullets, quotes and bold', async () => {
    const adapter = new MarkdownCopyTextAdapter(createJob(), provider);
    const { file } = await adapter.fromSliceSnapshot({
      snapshot: sliceOf([
        block('h', 'affine:paragraph', { type: 'h1', text: text('Heading') }),
        block('n1', 'affine:list', {
          type: 'numbered',
          checked: false,
          text: text('first'),
        }),
        block('n2', 'affine:list', {
          type: 'numbered',
          checked: false,
          text: text('second'),
        }),
        block('b', 'affine:list', {
          type: 'bulleted',
          checked: false,
          text: text('bullet'),
        }),
        block('q', 'affine:paragraph', { type: 'quote', text: text('quoted') }),
        block('p', 'affine:paragraph', {
          type: 'text',
          text: text('strong', { bold: true }),
        }),
      ]),
    });
    expect(file).toContain('# Heading');
    expect(file).toContain('1. first');
    expect(file).toContain('2. second');
    expect(file).toMatch(/[-*] bullet/);
    expect(file).toContain('> quoted');
    expect(file).toContain('**strong**');
  });

  test('a single paragraph copies without a trailing newline', async () => {
    const adapter = new MarkdownCopyTextAdapter(createJob(), provider);
    const { file } = await adapter.fromSliceSnapshot({
      snapshot: sliceOf([
        block('p', 'affine:paragraph', { type: 'text', text: text('plain') }),
      ]),
    });
    expect(file).toBe('plain');
  });

  const copy = async (children: BlockSnapshot[]) => {
    const adapter = new MarkdownCopyTextAdapter(createJob(), provider);
    const snapshot = sliceOf(children);
    return (await adapter.fromSliceSnapshot({ snapshot })).file;
  };
  const code = (insert: string) =>
    block('c', 'affine:code', {
      language: 'bash',
      wrap: false,
      caption: '',
      text: text(insert),
    });
  const paragraph = (insert: string) =>
    block('p', 'affine:paragraph', { type: 'text', text: text(insert) });

  test.each([
    'my_file_name.ts',
    'https://x.y/?a=1&b_c=2',
    'rm *.log && ls [a] <b> a_b*c',
  ])('copies %s as it is', async line => {
    expect(await copy([paragraph(line)])).toBe(line);
    expect(await copy([paragraph(line), paragraph('next')])).toBe(
      `${line}\n\nnext`
    );
  });

  test('copies part of one code block without fences', async () => {
    expect(await copy([code('npm run build')])).toBe('npm run build');
  });

  test('keeps the fences of code between other blocks', async () => {
    expect(await copy([paragraph('run'), code('npm run build')])).toContain(
      '```bash\nnpm run build\n```'
    );
  });

  const address = 'https://x.y/my_repo?a=1&b_c=2';
  const inline = (
    ops: [string, Record<string, unknown>?][],
    type = 'text',
    flavour = 'affine:paragraph'
  ) =>
    block('i', flavour, {
      type,
      text: {
        '$blocksuite:internal:text$': true,
        delta: ops.map(([insert, attributes]) =>
          attributes ? { insert, attributes } : { insert }
        ),
      },
    });

  test('copies a linked address as it is', async () => {
    const line = inline([['see '], [address, { link: address }]]);
    expect(await copy([line])).toBe(`see ${address}`);
    expect(await copy([line, paragraph('my_file')])).toBe(
      `see ${address}\n\nmy_file`
    );
    // Typed without a scheme, which the editor adds to the link.
    const typed = inline([['x.y/a_b', { link: 'https://x.y/a_b' }]]);
    expect(await copy([typed])).toBe('x.y/a_b');
  });

  test('does not escape an address between formatted text', async () => {
    const line = inline([
      ['my_file', { bold: true }],
      [' '],
      [address, { link: address }],
      [' '],
      ['x.y/a_b', { link: 'https://x.y/a_b' }],
      [' '],
      [address, { link: address, bold: true }],
    ]);
    const file = await copy([line]);
    expect(file).toContain(`**my\\_file** ${address} x.y/a_b `);
    expect(file.split(address)).toHaveLength(3);
    expect(await copy([line, inline([['Title']], 'h1')])).toContain(address);
  });

  test('keeps the title and the address of other links', async () => {
    expect(await copy([inline([['title', { link: address }]])])).toBe(
      '[title](https://x.y/my_repo?a=1\\&b_c=2)'
    );
  });

  test.each([
    ['affine:paragraph', 'h2'],
    ['affine:paragraph', 'quote'],
    ['affine:paragraph', 'text'],
    ['affine:list', 'bulleted'],
    ['affine:list', 'numbered'],
    ['affine:list', 'todo'],
  ])('copies text inside one %s (%s) without marks', async (flavour, type) => {
    const ops: [string, Record<string, unknown>?][] = [
      ['set my_var in '],
      ['my_file', { code: true }],
    ];
    expect(await copy([inline(ops, type, flavour)])).toBe(
      'set my_var in my_file'
    );
    // Bold and several blocks still need Markdown.
    expect(
      await copy([inline([...ops, ['!', { bold: true }]], type, flavour)])
    ).toContain('`my_file`**!**');
    expect(
      await copy([inline(ops, type, flavour), paragraph('next')])
    ).toContain('`my_file`');
  });

  test.each([
    ['affine:paragraph', 'h2', '## Title'],
    ['affine:paragraph', 'quote', '> Title'],
    ['affine:paragraph', 'text', 'Title'],
    ['affine:list', 'bulleted', '* Title'],
    ['affine:list', 'numbered', '1. Title'],
  ])('a selected %s block (%s) keeps its mark', async (flavour, type, mark) => {
    const copyWith = async (selection: object | undefined) => {
      const std = { selection: { find: () => selection } };
      const job = createJob([copyMiddleware(std as unknown as BlockStdScope)]);
      const adapter = new MarkdownCopyTextAdapter(job, provider);
      const snapshot = sliceOf([inline([['Title']], type, flavour)]);
      return (await adapter.fromSliceSnapshot({ snapshot })).file.trim();
    };
    // Selected as a block, for example with Escape.
    expect(await copyWith(undefined)).toBe(mark);
    // Its text is selected, also when that is all of it.
    expect(await copyWith({ from: { blockId: 'i' } })).toBe('Title');
  });

  test('the Copy button of a code block copies no fences', async () => {
    const std = { selection: { find: () => undefined } };
    const job = createJob([copyMiddleware(std as unknown as BlockStdScope)]);
    const adapter = new MarkdownCopyTextAdapter(job, provider);
    const snapshot = sliceOf([code('npm run build')]);
    expect((await adapter.fromSliceSnapshot({ snapshot })).file).toBe(
      'npm run build'
    );
  });

  test('an address with | works everywhere and does not split a table', async () => {
    const url = 'https://x.y/a_b?set=1|2';
    const line = inline([
      ['see ', { bold: true }],
      [url, { link: url }],
    ]);
    const file = await copy([line]);
    expect(file).toContain('https://x.y/a_b?set=1%7C2');
    expect(file).not.toMatch(/[|\\]/);
  });

  test('keeps the marks of a list item with children', async () => {
    const parent = inline([['one']], 'bulleted', 'affine:list');
    parent.children.push(inline([['two']], 'bulleted', 'affine:list'));
    expect(await copy([parent])).toMatch(/[-*] one\n\s+[-*] two/);
  });

  test('paste side is unchanged: Markdown text still imports as blocks', async () => {
    const adapter = new MarkdownCopyTextAdapter(createJob(), provider);
    const slice = await adapter.toSliceSnapshot({
      file: '1. one\n2. two',
      workspaceId: '',
      pageId: '',
    });
    const flavours = JSON.stringify(slice);
    expect(flavours).toContain('affine:list');
  });
});
