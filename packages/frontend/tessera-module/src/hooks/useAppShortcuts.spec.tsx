// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { useAppShortcuts } from './useAppShortcuts';

afterEach(cleanup);

function Todos() {
  const [open, setOpen] = useState(false);
  useAppShortcuts({
    zenDirtyRef: { current: false },
    zenTarget: null,
    dialogConfig: null,
    cmdOpen: open,
    setCmdOpen: setOpen,
  } as unknown as Parameters<typeof useAppShortcuts>[0]);
  return (
    <>
      <button type="button">before</button>
      {open && <input autoFocus aria-label="Jump" />}
    </>
  );
}
const ctrlK = () =>
  fireEvent.keyDown(document.activeElement!, { key: 'k', ctrlKey: true });

it('TO10 Ctrl+K opens "Jump or Run" and not the search of the app as well', () => {
  const appSearch = vi.fn();
  window.addEventListener('keydown', appSearch);
  const { queryByLabelText } = render(<Todos />);
  ctrlK();
  window.removeEventListener('keydown', appSearch);
  expect(queryByLabelText('Jump')).not.toBeNull();
  expect(appSearch).not.toHaveBeenCalled();
});

it('TO10 the focus is back where it was after the window closes', () => {
  const { getByText, getByLabelText } = render(<Todos />);
  act(() => getByText('before').focus());
  ctrlK();
  expect(document.activeElement).toBe(getByLabelText('Jump'));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(document.activeElement).toBe(getByText('before'));
});
