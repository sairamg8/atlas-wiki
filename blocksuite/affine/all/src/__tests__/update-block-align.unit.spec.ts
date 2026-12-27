import { TextAlign } from '@blocksuite/affine-model';
import { expect, test, vi } from 'vitest';

import { updateBlockAlign } from '../../../blocks/note/src/commands/update-block-align.js';

test('aligning selected blocks counts as done, also without a text selection', () => {
  const updateBlock = vi.fn();
  const next = vi.fn();
  const model = {};
  updateBlockAlign(
    {
      std: {
        store: { updateBlock },
        host: { selection: { find: () => null } },
      },
      textAlign: TextAlign.Center,
      selectedBlocks: [{ model }],
    } as never,
    next
  );
  expect(updateBlock).toHaveBeenCalledExactlyOnceWith(model, {
    textAlign: TextAlign.Center,
  });
  expect(next).toHaveBeenCalledTimes(1);
});
