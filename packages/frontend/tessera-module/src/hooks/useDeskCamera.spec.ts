// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react';
import type { TesseraItem } from '@tessera/core';
import { afterEach, expect, test } from 'vitest';

import { useDeskCamera } from './useDeskCamera';

afterEach(cleanup);

test('the Desk opens with every card in the window', () => {
  const viewport = document.createElement('div');
  Object.defineProperties(viewport, {
    clientWidth: { value: 742 },
    clientHeight: { value: 574 },
  });
  const viewportRef = { current: viewport };
  const items = [140, 430, 720, 1010].map(x => ({
    x,
    y: 140,
  })) as TesseraItem[];
  const cancelCardDragRef = { current: null };
  const { result } = renderHook(() =>
    useDeskCamera({
      viewportRef,
      scopedItems: items,
      allItems: items,
      cancelCardDragRef,
    })
  );
  const { pan, zoom } = result.current;
  for (const card of items) {
    expect(card.x * zoom + pan.x).toBeGreaterThanOrEqual(0);
    expect((card.x + 268) * zoom + pan.x).toBeLessThanOrEqual(742);
  }
});
