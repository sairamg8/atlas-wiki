// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { FILE_WAIT_MS } from './zen/useZenFileJobs';
import {
  App,
  ask,
  click,
  ctrlS,
  files,
  finish,
  isOpen,
  key,
  pick,
  popup,
  readers,
  setupZenSheet,
  stored,
  todo,
  typeStep,
} from './zenSheetTestkit';

vi.mock('../services/audio', () => ({
  AudioEngine: { playPop: vi.fn(), playCompletionTone: vi.fn() },
}));

setupZenSheet();

it.each(['Ctrl+S', 'Save & Close'])('%s waits for a picked file', async how => {
  render(<App item={todo} />);
  pick('receipt.png');
  await (how === 'Ctrl+S' ? ctrlS() : click(how));
  expect(isOpen()).toBe(true);
  const button = screen.getByText('Waiting for file…').closest('button')!;
  expect(button.disabled).toBe(true);
  // What is typed while waiting is saved too.
  typeStep('Balcony');
  await finish(() => readers[0]!.ok());
  expect(isOpen()).toBe(false);
  expect(files()).toEqual(['receipt.png']);
  expect(stored.items!.map(s => s.text)).toEqual(['Balcony']);
});

it('Enter on "Remove" of a file is not taken by its preview', () => {
  const attachments = [
    { id: 'f', name: 'a.png', size: 1, type: 'image/png', dataUrl: null },
  ];
  render(<App item={{ ...todo, attachments } as typeof todo} />);
  // `false` means that the browser does not press the button.
  const press = (label: string) =>
    fireEvent.keyDown(screen.getByLabelText(label), { key: 'Enter' });
  expect(press('Remove a.png')).toBe(true);
  expect(press('Preview a.png')).toBe(false);
});

it('a file that cannot be read holds the save back and shows the real error', async () => {
  render(<App item={todo} />);
  pick('good.png', 'bad.png');
  await ctrlS();
  await finish(() => {
    readers[0]!.ok();
    readers[1]!.fail('Permission denied');
  });
  expect(isOpen()).toBe(true);
  expect(popup).toHaveBeenCalledWith(
    'bad.png could not be read: Permission denied'
  );
  expect(screen.getByRole('status').textContent).toContain('Permission denied');
  await ctrlS();
  expect(isOpen()).toBe(false);
  expect(files()).toEqual(['good.png']);
});

it('a file that never finishes does not block the editor', async () => {
  render(<App item={todo} />);
  pick('cloud.png');
  await ctrlS();
  await act(async () => void vi.advanceTimersByTime(FILE_WAIT_MS));
  expect(isOpen()).toBe(true);
  expect(popup.mock.lastCall![0]).toContain('still being read');
  await click('Save & Close');
  expect(isOpen()).toBe(false);
  expect(files()).toEqual([]);
  // Too late: it must not land in the todo when it is opened again.
  await click('Open');
  await finish(() => readers[0]!.ok());
  expect(screen.queryByLabelText('Preview cloud.png')).toBeNull();
});

it('closing asks while a file is read, and Discard drops the waiting save', async () => {
  ask.mockResolvedValue({ confirmed: true });
  render(<App item={todo} />);
  pick('receipt.png');
  await ctrlS();
  await key({ key: 'Escape' });
  expect(ask).toHaveBeenCalledOnce();
  expect(isOpen()).toBe(false);
  await finish(() => readers[0]!.ok());
  expect(files()).toEqual([]);
  expect(stored.updatedAt).toBe(1);
});

it('"+ Add File" opens the files at once on a computer, which has no camera', () => {
  render(<App item={todo} />);
  const opened = vi.fn();
  screen.getByLabelText('Attach files').addEventListener('click', opened);
  fireEvent.click(screen.getByText('+ Add File'));
  expect(opened).toHaveBeenCalledOnce();
  expect(screen.queryByText('Take Photo')).toBeNull();
});
