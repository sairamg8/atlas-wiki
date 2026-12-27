import { html } from 'lit';
import { expect, test } from 'vitest';

import { createShapeDraggingOverlay } from '../../../../widgets/edgeless-toolbar/src/draggable/overlay-factory.js';

test('a click on the drag layer leaves the cursor in the editor', () => {
  const host = document.createElement('div');
  const element = document.createElement('button');
  document.body.append(host, element);
  const { mask } = createShapeDraggingOverlay({
    edgelessRect: { width: 100, height: 100 },
    parentToMount: host,
    element,
    elementInfo: { preview: html`<svg></svg>`, data: {} },
  } as unknown as Parameters<typeof createShapeDraggingOverlay>[0]);

  // Otherwise the browser moves the selection next to the editor, and its keys do nothing.
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  mask.querySelector('svg')!.dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);
});
