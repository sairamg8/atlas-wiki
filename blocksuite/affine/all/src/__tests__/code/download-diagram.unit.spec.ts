import { describe, expect, test } from 'vitest';

import { toStandaloneSvg } from '../../../../blocks/code/src/preview/download-diagram.js';

const parse = (svg: string) =>
  new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

const DIAGRAM =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -4 200 100" width="100%" style="max-width: 200px"><path d="M 0,0L 9,9"/></svg>';

describe('toStandaloneSvg', () => {
  test('puts white paper below the whole drawing', () => {
    const root = parse(toStandaloneSvg(DIAGRAM, 'svg'));
    const paper = root.children[0];

    expect(paper.tagName).toBe('rect');
    expect(paper.getAttribute('style')).toContain('fill: white');
    expect(
      ['x', 'y', 'width', 'height'].map(name => paper.getAttribute(name))
    ).toEqual(['-8', '-4', '200', '100']);
    expect(root.children[1].tagName).toBe('path');
  });

  test('gives an SVG its own size and a PNG twice as many pixels', () => {
    const size = (type: 'svg' | 'png') => {
      const root = parse(toStandaloneSvg(DIAGRAM, type));
      expect(root.hasAttribute('style')).toBe(false);
      return [root.getAttribute('width'), root.getAttribute('height')];
    };
    expect(size('svg')).toEqual(['200', '100']);
    expect(size('png')).toEqual(['400', '200']);
  });

  test('keeps a very large PNG within the limit of a canvas', () => {
    const svg = DIAGRAM.replace('200 100', '16384 4096');
    const root = parse(toStandaloneSvg(svg, 'png'));
    expect(root.getAttribute('width')).toBe('8192');
    expect(root.getAttribute('height')).toBe('2048');
  });

  test('says so when there is nothing to draw', () => {
    expect(() =>
      toStandaloneSvg('<svg xmlns="http://www.w3.org/2000/svg"/>', 'svg')
    ).toThrow('The drawing has no size.');
  });
});
