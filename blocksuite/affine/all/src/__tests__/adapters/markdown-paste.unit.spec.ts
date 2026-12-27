import {
  HtmlAdapter,
  indexAfterReplace,
  MarkdownAdapter,
} from '@blocksuite/affine-shared/adapters';
import type { BlockSnapshot } from '@blocksuite/store';
import { AssetsManager, MemoryBlobCRUD } from '@blocksuite/store';
import { describe, expect, test } from 'vitest';

import { createJob } from '../utils/create-job.js';
import { getProvider } from '../utils/get-provider.js';

const provider = getProvider();

type Delta = { insert: string }[];

/** One line per block: indent, name, text. */
const show = (blocks: BlockSnapshot[], depth = 0): string[] =>
  blocks.flatMap(({ flavour, props, children }) => {
    const { delta = [] } = (props.text ?? {}) as { delta?: Delta };
    const text = delta.map(op => op.insert).join('');
    const line = `${flavour.replace('affine:', '')} ${JSON.stringify(text)}`;
    return ['  '.repeat(depth) + line, ...show(children, depth + 1)];
  });

const paste = async (file: string) => {
  const slice = await new MarkdownAdapter(
    createJob(),
    provider
  ).toSliceSnapshot({ file, assets: undefined, workspaceId: '', pageId: '' });
  const [first] = slice?.content ?? [];
  return show(
    first?.flavour === 'affine:note' ? first.children : (slice?.content ?? [])
  );
};

/** Atlas: Markdown from an editor or a terminal, pasted as plain text. */
describe('paste Markdown text', () => {
  test('keeps a line break that ends a line', async () => {
    expect(await paste('Street 5  \nHyderabad')).toEqual([
      'paragraph "Street 5\\nHyderabad"',
    ]);
    expect(await paste('Street 5\\\nHyderabad')).toEqual([
      'paragraph "Street 5\\nHyderabad"',
    ]);
  });

  test('keeps nested lists, whatever their mark', async () => {
    for (const mark of ['*', '+', '-']) {
      const text = `${mark} a\n  ${mark} nested\n    ${mark} deep`;
      expect(await paste(text)).toEqual([
        'list "a"',
        '  list "nested"',
        '    list "deep"',
      ]);
    }
    expect(await paste('1. one\n   1. sub')).toEqual([
      'list "one"',
      '  list "sub"',
    ]);
  });

  test('keeps a code block inside a step', async () => {
    expect(await paste('1. run\n\n   ```sh\n   ls\n   ```\n2. done')).toEqual([
      'list "run"',
      '  code "ls"',
      'list "done"',
    ]);
  });

  test('an indented code block ends where it ends', async () => {
    expect(await paste(' ```js\n a()\n ```\n\n# Next')).toEqual([
      'code "a()"',
      'paragraph "Next"',
    ]);
  });

  test('keeps a space at the start of plain text', async () => {
    expect(await paste(' plain')).toEqual(['paragraph " plain"']);
  });
});

test('HTML export escapes the title', async () => {
  const { file } = await new HtmlAdapter(createJob(), provider).fromDocSnapshot(
    {
      snapshot: {
        type: 'page',
        meta: { id: 'a', title: 'List<String> & $&', createDate: 0, tags: [] },
        blocks: {
          type: 'block',
          id: 'page',
          flavour: 'affine:page',
          props: {},
          children: [],
        },
      },
      assets: new AssetsManager({ blob: new MemoryBlobCRUD() }),
    }
  );
  expect(file).toContain('<h1>List&lt;String&gt; &amp; $&amp;</h1>');
});

describe('caret after a pasted address became a doc link', () => {
  const link = { insert: 'https://atlas/workspace/a/b', attributes: {} };
  const ref = { insert: ' ', attributes: {} };

  test('ends up behind the link, not behind the length of the address', () => {
    expect(indexAfterReplace(link.insert.length, [link], [ref])).toBe(1);
  });

  test('keeps the text before the link', () => {
    const before = [{ insert: 'see ' }, link, { insert: ' for more' }];
    const after = [{ insert: 'see ' }, ref, { insert: ' for more' }];
    expect(indexAfterReplace(4 + link.insert.length, before, after)).toBe(5);
  });

  test('does not move for a link that comes later', () => {
    const before = [{ insert: 'text' }, { insert: ' and ' }, link];
    const after = [{ insert: 'text' }, { insert: ' and ' }, ref];
    expect(indexAfterReplace(4, before, after)).toBe(4);
  });
});
