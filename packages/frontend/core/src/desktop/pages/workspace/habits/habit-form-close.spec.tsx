/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// The real dialogs: which key closes which one is their work.
vi.mock('@affine/component', async () => ({
  ...(await import('./test-parts')),
  ...(await import('@affine/component/ui/modal')),
}));
vi.mock('@affine/core/modules/db', () => ({}));
vi.mock('@affine/core/modules/workspace', () => ({}));

import { ConfirmModalProvider } from '@affine/component/ui/modal';

import { HabitForm } from './habit-form';

const onClose = vi.fn();
const onSave = vi.fn();

beforeEach(() => {
  vi.unstubAllGlobals(); // the dialogs need custom elements
  render(
    <ConfirmModalProvider>
      <HabitForm habit={null} onSave={onSave} onClose={onClose} />
    </ConfirmModalProvider>
  );
});
afterEach(() => {
  cleanup();
  onClose.mockClear();
});

const name = () => screen.getByLabelText<HTMLInputElement>('Name');
const type = () => fireEvent.change(name(), { target: { value: 'Medicine' } });
/** The Escape key. Back on Android sends the same key (back-button.ts). */
const escape = () =>
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key: 'Escape',
    code: 'Escape',
  });
const question = () => screen.queryByText('Discard changes?');

test('Escape closes the form while nothing is typed', () => {
  escape();
  expect(onClose).toHaveBeenCalledOnce();
  expect(question()).toBeNull();
});

test('Escape on a changed form asks, and a second one keeps the text', () => {
  type();
  escape();
  expect(question()).not.toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  escape();
  expect(question()).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  expect(name().value).toBe('Medicine');
});

test('the close button of a changed form asks too, and Discard closes it', () => {
  type();
  fireEvent.click(screen.getByTestId('modal-close-button'));
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Discard'));
  expect(onClose).toHaveBeenCalledOnce();
  expect(onSave).not.toHaveBeenCalled();
});

test('after "Keep editing" the cursor is back in the text field', async () => {
  name().focus();
  type();
  escape();
  expect(document.activeElement).not.toBe(name());
  fireEvent.click(screen.getByText('Keep editing'));
  await vi.waitFor(() => expect(document.activeElement).toBe(name()));
});
