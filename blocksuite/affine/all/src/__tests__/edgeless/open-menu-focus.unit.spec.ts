import { afterEach, expect, test } from 'vitest';

import { isFocusInOpenLayer } from '../../../../../framework/std/src/inline/range/open-layer.js';

afterEach(() => document.body.replaceChildren());

test('a mouse move over a canvas does not take the focus of an open menu', () => {
  document.body.innerHTML =
    '<div role="menu" tabindex="-1"><div role="menuitem" tabindex="-1"></div></div>' +
    '<div role="dialog" tabindex="-1"><editor-host tabindex="0"></editor-host></div>' +
    '<button></button><editor-host tabindex="0"></editor-host>';
  const [inDialog, host] =
    document.querySelectorAll<HTMLElement>('editor-host');
  const focus = (selector: string) =>
    document.querySelector<HTMLElement>(selector)!.focus();

  focus('[role="menuitem"]');
  expect(isFocusInOpenLayer(host)).toBe(true);
  focus('button');
  expect(isFocusInOpenLayer(host)).toBe(false);
  // The editor of a preview window is in the window itself.
  focus('[role="dialog"]');
  expect(isFocusInOpenLayer(inDialog)).toBe(false);
});
