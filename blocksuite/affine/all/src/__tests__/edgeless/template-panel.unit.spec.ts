import { EdgelessTemplatePanel } from '@blocksuite/affine-gfx-template';
import { nothing } from 'lit';
import { afterEach, expect, test, vi } from 'vitest';

/** The panel without its content: that needs a whole editor. */
class Panel extends EdgelessTemplatePanel {
  static dragging = false;
  override get isDragging() {
    return Panel.dragging;
  }
  override render() {
    return nothing as never;
  }
}
Object.assign(Panel.prototype, {
  _initDragController: () => {},
  _initCategory: () => Promise.resolve(),
});
customElements.define('test-templates-panel', Panel);

afterEach(() => document.body.replaceChildren());

test('Escape closes the templates, also from the search field', async () => {
  const panel = document.createElement('test-templates-panel') as Panel;
  const close = vi.fn();
  panel.addEventListener('closepanel', close);
  document.body.append(panel);
  await panel.updateComplete;
  const input = document.createElement('input');
  panel.append(input);
  const escape = (target: EventTarget) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );

  escape(document.body);
  expect(close).toBeCalledTimes(1);
  escape(input);
  expect(close).toBeCalledTimes(2);

  // While a sticker hangs on the mouse, Escape only drops that.
  Panel.dragging = true;
  escape(document.body);
  expect(close).toBeCalledTimes(2);
});
