import { expect, test } from 'vitest';

import { renderMermaidSvg } from '../index';

// The app shows a diagram in IBM Plex Mono: a letter is 0.6 of the font size.
// The renderer knows that width under the name `monospace` only, and a label
// that it measures too small is cut off.
test('a Mermaid label is as wide as the font that the app shows', () => {
  const { svg } = renderMermaidSvg({
    code: 'graph TD\nA[Done] -->|yes| B[iiiiWWWW]',
    options: { fontFamily: 'IBM Plex Mono, monospace' },
  });
  const widths = [...svg.matchAll(/<foreignObject width="([\d.]+)"/g)];
  expect(widths.map(([, width]) => Math.round(Number(width)))).toEqual([
    29, 38, 77,
  ]);
});
