import { expect, test } from 'vitest';

import { linkDeltaToHtmlAdapterMatcher } from '../../../../inlines/link/src/adapters/html/inline-delta';
import { onVBeforeinput } from '../../../../rich-text/src/hooks';

/** What becomes a link when a space is typed after `text`. */
function typed(text: string) {
  const links: string[] = [];
  onVBeforeinput({
    data: ' ',
    attributes: {},
    inlineRange: { index: text.length, length: 0 },
    inlineEditor: {
      yText: { length: text.length },
      getDeltasByInlineRange: () => [],
      getLine: () => ({
        line: { vTextContent: text },
        lineIndex: 0,
        rangeIndexRelatedToLine: text.length,
      }),
      formatText: (
        { index, length }: { index: number; length: number },
        { link }: { link: string }
      ) => links.push(`${text.slice(index, index + length)} -> ${link}`),
    },
  } as unknown as Parameters<typeof onVBeforeinput>[0]);
  return links;
}

test('a typed mail address opens a mail, not a website', () => {
  expect(typed('write to me@home.de')).toEqual([
    'me@home.de -> mailto:me@home.de',
  ]);
});

test('the full stop of a sentence is not part of the address', () => {
  expect(typed('see https://a.dev/x.')).toEqual([
    'https://a.dev/x -> https://a.dev/x',
  ]);
  expect(typed('see www.b.dev,')).toEqual(['www.b.dev -> https://www.b.dev']);
  expect(typed('https://a.dev/?q=1')).toEqual([
    'https://a.dev/?q=1 -> https://a.dev/?q=1',
  ]);
  expect(typed('no link here...')).toEqual([]);
});

test('an exported page has the full address of a link that lacks it', () => {
  type Matcher = { toAST: (delta: object, context: object) => object };
  let matcher!: Matcher;
  linkDeltaToHtmlAdapterMatcher.setup({
    addImpl: (_: unknown, impl: () => Matcher) => (matcher = impl()),
  } as never);
  const href = (link: string) =>
    matcher.toAST({ insert: 'x', attributes: { link } }, {});
  expect(href('www.b.dev')).toMatchObject({
    properties: { href: 'https://www.b.dev' },
  });
  expect(href('me@home.de')).toMatchObject({
    properties: { href: 'mailto:me@home.de' },
  });
});
