import { EditPropsStore } from '@blocksuite/affine-shared/services';
import type { DisposableGroup } from '@blocksuite/global/disposable';
import type { BlockStdScope } from '@blocksuite/std';
import type { Viewport } from '@blocksuite/std/gfx';

/** Saves the position on the canvas when it closes, also when the page or the app closes with it. */
export function storeViewport(
  std: BlockStdScope,
  viewport: Viewport,
  disposables: DisposableGroup
) {
  const save = () => {
    const { centerX, centerY, zoom } = viewport;
    std.get(EditPropsStore).setStorage('viewport', { centerX, centerY, zoom });
  };
  disposables.addFromEvent(window, 'pagehide', save);
  disposables.add(save);
}
