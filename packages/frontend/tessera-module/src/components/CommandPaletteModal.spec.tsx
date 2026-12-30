// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createInitialSnapshot } from '@tessera/core';
import { afterEach, expect, test, vi } from 'vitest';

import { CommandPaletteModal } from './CommandPaletteModal';

afterEach(cleanup);

const [seed] = createInitialSnapshot(1).items;
const items = ['Buy milk', 'Buy bread', 'Call mum'].map((title, i) => ({
  ...seed!,
  id: `t${i}`,
  key: `TES-${i}`,
  title,
}));

test('the keyboard is enough to jump to a todo', () => {
  const onSelectItem = vi.fn();
  const noop = vi.fn();
  render(
    <CommandPaletteModal
      open
      items={items}
      onClose={noop}
      onSelectItem={onSelectItem}
      onCreateDraft={noop}
      onSetView={noop}
      onToggleControls={noop}
      onOpenSync={noop}
      onOpenTones={noop}
    />
  );
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'buy' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSelectItem).toHaveBeenLastCalledWith(items[0]);

  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  expect(document.activeElement?.textContent).toContain('Buy bread');
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  expect(document.activeElement?.textContent).toContain('Buy bread');
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
  expect(document.activeElement).toBe(input);
});

test('a status has its name, and no match says so', () => {
  const noop = vi.fn();
  render(
    <CommandPaletteModal
      open
      items={[{ ...items[0]!, status: 'on_hold' }]}
      onClose={noop}
      onSelectItem={noop}
      onCreateDraft={noop}
      onSetView={noop}
      onToggleControls={noop}
      onOpenSync={noop}
      onOpenTones={noop}
    />
  );
  expect(screen.getByText('On Hold')).toBeTruthy();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'zzz' } });
  expect(screen.getByText('Nothing found.')).toBeTruthy();
});
