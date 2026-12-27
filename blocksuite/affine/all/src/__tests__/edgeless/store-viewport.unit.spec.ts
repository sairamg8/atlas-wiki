import { DisposableGroup } from '@blocksuite/global/disposable';
import type { BlockStdScope } from '@blocksuite/std';
import type { Viewport } from '@blocksuite/std/gfx';
import { expect, test, vi } from 'vitest';

import { storeViewport } from '../../../../blocks/root/src/edgeless/utils/store-viewport.js';

test('the position on a canvas is saved when the app closes with the canvas open', () => {
  const setStorage = vi.fn();
  const std = { get: () => ({ setStorage }) } as unknown as BlockStdScope;
  const viewport = { centerX: 300, centerY: -120, zoom: 0.7 } as Viewport;
  const disposables = new DisposableGroup();
  storeViewport(std, viewport, disposables);
  expect(setStorage).not.toBeCalled();

  window.dispatchEvent(new Event('pagehide'));
  expect(setStorage).toBeCalledWith('viewport', viewport);

  disposables.dispose();
  expect(setStorage).toBeCalledTimes(2);
  window.dispatchEvent(new Event('pagehide'));
  expect(setStorage).toBeCalledTimes(2);
});
