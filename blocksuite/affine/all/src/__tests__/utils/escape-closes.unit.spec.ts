import { expect, test } from 'vitest';

import { EmbedIframeLinkInputBase } from '../../../../blocks/embed/src/embed-iframe-block/components/embed-iframe-link-input-base';
import { LatexEditorMenu } from '../../../../inlines/latex/src/latex-node/latex-editor-menu';

const press = (target: EventTarget, key: string, isComposing = false) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing }));

test('Escape closes the small window of an equation, but not while a word is composed', () => {
  // Only the keys, not the text field with its editor.
  class Menu extends LatexEditorMenu {
    override render() {
      return undefined as never;
    }
  }
  customElements.define('test-equation-menu', Menu);
  const menu = document.createElement('test-equation-menu') as Menu;
  menu.abortController = new AbortController();
  menu.latexSignal = { value: 'x' } as never;
  menu.std = {
    get: () => ({ theme$: { subscribe: () => () => {} } }),
  } as never;
  document.body.append(menu);
  press(menu, 'Escape', true);
  expect(menu.abortController.signal.aborted).toBe(false);
  press(menu, 'Escape');
  expect(menu.abortController.signal.aborted).toBe(true);
  menu.remove();
});

test('Escape closes the window that asks for the link to embed', () => {
  customElements.define('test-embed-link', EmbedIframeLinkInputBase);
  const popup = document.createElement(
    'test-embed-link'
  ) as EmbedIframeLinkInputBase;
  popup.abortController = new AbortController();
  popup.addEventListener('keydown', popup['handleKeyDown']);
  press(popup, 'Escape');
  expect(popup.abortController.signal.aborted).toBe(true);
});
