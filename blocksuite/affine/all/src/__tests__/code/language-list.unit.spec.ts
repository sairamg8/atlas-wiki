import { signal } from '@preact/signals-core';
import { afterEach, expect, test } from 'vitest';

import { CODE_BLOCK_LANGUAGES } from '../../../../blocks/code/src/code-languages.js';
import { LanguageListButton } from '../../../../blocks/code/src/code-toolbar/components/lang-button.js';

const STORAGE_KEY = 'blocksuite:code-block:lang-list';

customElements.define('test-language-list-button', LanguageListButton);

/** Opens the button once and returns the language names it would offer. */
function offeredLanguages() {
  const button = new LanguageListButton();
  Object.assign(button, {
    blockComponent: {
      langs: CODE_BLOCK_LANGUAGES,
      languageName$: signal('Plain Text'),
      store: { readonly: false },
    },
  });
  document.body.append(button);
  button.remove();
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
  return saved.map((item: { name: string }) => item.name) as string[];
}

afterEach(() => localStorage.clear());

test('ASCII is one of the languages', () => {
  expect(offeredLanguages()).toContain('ascii');
});

test('a list saved by an older version gets the new languages once', () => {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([
      { label: 'Rust', name: 'rust' },
      { label: 'Plain Text', name: '__plain_text__' },
    ])
  );

  offeredLanguages();
  const names = offeredLanguages();

  expect(names.filter(name => name === 'ascii')).toHaveLength(1);
  expect(names.filter(name => name === 'rust')).toHaveLength(1);
  // The order that the user made stays.
  expect(names.slice(-2)).toEqual(['rust', '__plain_text__']);
});
