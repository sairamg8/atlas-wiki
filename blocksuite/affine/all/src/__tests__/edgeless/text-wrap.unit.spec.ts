import type { TextElementModel } from '@blocksuite/affine-model';
import { afterEach, expect, test, vi } from 'vitest';
import * as Y from 'yjs';

import { textDeltas } from '../../../../gfx/text/src/element-renderer/utils.js';

afterEach(() => vi.restoreAllMocks());

const model = (hasMaxWidth: boolean) => {
  const text = new Y.Doc().getText('t');
  text.insert(0, 'Who');
  return { text, w: 29.9, hasMaxWidth } as unknown as TextElementModel;
};

test('a text without a fixed width stays in one line where its font is a bit wider', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    font: '',
    measureText: (s: string) => ({ width: s.length * 10 }),
  } as unknown as CanvasRenderingContext2D & ImageBitmapRenderingContext);

  expect(textDeltas(model(false), '10px a')).toEqual([{ insert: 'Who' }]);
  expect(textDeltas(model(true), '10px b')[0].insert).toBe('Wh\no');
});
