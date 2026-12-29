import assert from 'node:assert/strict';
import test from 'node:test';

import { readCss } from './cssFiles.ts';

/** What a rule of the stylesheet sets, over all places with exactly this selector. */
const style = (file: string, selector: string) => {
  const out: Record<string, string> = {};
  readCss(file).walkRules(rule => {
    if (rule.parent?.type !== 'root' || rule.selector !== selector) return;
    rule.walkDecls(d => void (out[d.prop] = d.value));
  });
  return out;
};

for (const [name, file, selector] of [
  ['TO9 group in the top bar', 'base.css', '.ws-switch-btn'],
  [
    'TO19 label of a link',
    'feature-content/due-and-overdue.css',
    '.zen-tether-label-btn',
  ],
])
  test(`${name}: a long text leaves the buttons next to it in the window`, () => {
    assert.ok(style(`src/styles/app/${file}`, selector!)['max-width']);
  });

test('TO9 a long name breaks in the menu, so its count stays visible', () => {
  const item = '.ws-switch-item > span:first-child';
  assert.equal(
    style('src/styles/app/feature-navigation.css', item)['overflow-wrap'],
    'anywhere'
  );
});
