// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { PromptModal } from './prompt-modal';

// happy-dom cannot build the element that the real window moves its nodes to.
vi.mock('./modal', async () => ({
  Modal: (await import('@radix-ui/react-dialog')).Root,
}));

afterEach(cleanup);

test('a required name of only spaces is not taken', () => {
  const onConfirm = vi.fn();
  render(
    <PromptModal open required confirmText="Save" onConfirm={onConfirm} />
  );
  const input = screen.getByTestId('prompt-modal-input');
  const save = screen.getByTestId<HTMLButtonElement>('prompt-modal-confirm');
  fireEvent.change(input, { target: { value: '   ' } });
  expect(save.disabled).toBe(true);
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: 'Picks' } });
  expect(save.disabled).toBe(false);
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onConfirm).toHaveBeenCalledWith('Picks');
});
