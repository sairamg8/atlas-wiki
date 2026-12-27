import { Text } from '@blocksuite/store';
import { expect, test } from 'vitest';
import * as Y from 'yjs';

import { BlockRenderer } from '../../../../blocks/database/src/detail-panel/block-renderer';

customElements.define(
  'detail-title',
  class extends BlockRenderer {
    override render() {
      return undefined;
    }
  }
);

test('the page of a new row shows "Untitled" where the title goes', () => {
  const yText = new Y.Doc().getText('title');
  const title = document.createElement('detail-title') as BlockRenderer;
  title.host = {
    store: { getBlock: () => ({ model: { text: new Text(yText) } }) },
  } as never;
  document.body.append(title);
  expect(title.classList.contains('empty')).toBe(true);
  yText.insert(0, 'Milk');
  expect(title.classList.contains('empty')).toBe(false);
  title.remove();
});
