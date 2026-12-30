import {
  HtmlAdapter,
  MarkdownAdapter,
} from '@blocksuite/affine-shared/adapters';
import {
  type BlockSnapshot,
  type DocSnapshot,
  getAssetName,
} from '@blocksuite/store';
import { expect, test } from 'vitest';

import { createJob } from '../utils/create-job.js';
import { getProvider } from '../utils/get-provider.js';

const provider = getProvider();

const text = (insert: string, attributes?: Record<string, unknown>) => ({
  '$blocksuite:internal:text$': true,
  delta: insert ? [attributes ? { insert, attributes } : { insert }] : [],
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

const docOf = (blocks: BlockSnapshot[]): DocSnapshot => ({
  type: 'page',
  meta: { id: 'doc', title: 'Doc', createDate: 0, tags: [] },
  blocks: block('page', { title: text('Doc') }, [
    block('note', { displayMode: 'both' }, blocks),
  ]),
});

const doc = docOf([
  block('callout', { icon: { type: 'emoji', unicode: '🔥' }, text: text('') }, [
    block('paragraph', { type: 'text', text: text('In the callout') }),
  ]),
  block('latex', { latex: 'E=mc^2' }),
  block('paragraph', { type: 'text', text: text(' ', { latex: 'a_2' }) }),
  block('attachment', { name: 'Plan.step', size: 5, type: '', sourceId: 'id' }),
  block('bookmark', { url: 'https://example.com/', title: 'Example' }),
  block('embed-youtube', { url: 'https://youtube.com/1', title: 'Film' }),
  block('embed-iframe', { url: 'https://open.spotify.com/1', title: 'Song' }),
]);

const exported = async (
  Adapter: typeof MarkdownAdapter | typeof HtmlAdapter
) => {
  const job = createJob();
  job.assets.set('id', new Blob(['Hello']));
  const result = await new Adapter(job, provider).fromDocSnapshot({
    snapshot: doc,
    assets: job.assetsManager,
  });
  return { ...result, job };
};

test('Markdown has the files, equations, links and the icon of a callout', async () => {
  const { file, assetsIds, job } = await exported(MarkdownAdapter);
  expect(file).toBe(`# Doc

> \\[!🔥]
>
> In the callout

$$
E=mc^2
$$

$a_2$

[Plan.step](assets/id.step)

[Example](https://example.com/)

[Film](https://youtube.com/1)

[Song](https://open.spotify.com/1)
`);
  expect(assetsIds).toEqual(['id']);
  expect(getAssetName(job.assets, 'id')).toBe('id.step');

  const back = await new MarkdownAdapter(job, provider).toDocSnapshot({ file });
  expect(JSON.stringify(back.blocks)).toContain(
    '"props":{"icon":{"type":"emoji","unicode":"🔥"}}'
  );
});

test('HTML has the files, equations and links', async () => {
  const { file, assetsIds } = await exported(HtmlAdapter);
  for (const part of [
    'In the callout',
    '<p>$$E=mc^2$$</p>',
    '$a_2$',
    '<a href="assets/id.step" download="Plan.step">Plan.step</a>',
    '<a href="https://example.com/">Example</a>',
    '<a href="https://youtube.com/1">Film</a>',
    '<a href="https://open.spotify.com/1">Song</a>',
  ])
    expect(file).toContain(part);
  expect(assetsIds).toEqual(['id']);
});
