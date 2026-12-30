import test from 'ava';

import { renderMermaidSvg } from '../index.js';

// The app shows a diagram in IBM Plex Mono: a letter is 0.6 of the font size.
// The renderer knows that width under the name `monospace` only, and a label
// that it measures too small is cut off.
test('a Mermaid label is as wide as the font that the app shows', t => {
  const { svg } = renderMermaidSvg({
    code: 'graph TD\nA[Done] -->|yes| B[iiiiWWWW]',
    options: { fontFamily: 'IBM Plex Mono, monospace' },
  });
  const widths = [...svg.matchAll(/<foreignObject width="([\d.]+)"/g)];
  t.deepEqual(
    widths.map(([, width]) => Math.round(Number(width))),
    [29, 38, 77]
  );
});
