import { expect, test, vi } from 'vitest';

import { HeaderAreaTextCell } from '../../../../blocks/database/src/properties/title/text';

customElements.define('title-enter-cell', HeaderAreaTextCell);

const press = (init: KeyboardEventInit) => {
  const cell = new HeaderAreaTextCell();
  const leave = vi.fn();
  Object.defineProperty(cell, 'selectCurrentCell', { value: leave });
  const event = new KeyboardEvent('keydown', { cancelable: true, ...init });
  cell['_handleKeyDown'](event);
  return { left: leave.mock.calls, stopped: event.defaultPrevented };
};

test('Enter confirms the title of a row, as in every other column', () => {
  expect(press({ key: 'Enter' })).toEqual({ left: [[false]], stopped: true });
});

test('Shift+Enter still gives a line break in the title', () => {
  expect(press({ key: 'Enter', shiftKey: true })).toEqual({
    left: [],
    stopped: false,
  });
});

test('Enter that ends an input method does not leave the cell', () => {
  expect(press({ key: 'Enter', isComposing: true }).left).toEqual([]);
});
