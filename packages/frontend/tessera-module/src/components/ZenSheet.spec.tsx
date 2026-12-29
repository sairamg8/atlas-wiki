// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import type { TesseraItem } from '@tessera/core';
import { expect, it, vi } from 'vitest';

import { loadZenDraftJournal } from '../services/zenDraftJournal';
import {
  App,
  ask,
  ctrlS,
  files,
  isOpen,
  key,
  NOW,
  setupZenSheet,
  stored,
  sync,
  todo,
  typeStep,
} from './zenSheetTestkit';

vi.mock('../services/audio', () => ({
  AudioEngine: { playPop: vi.fn(), playCompletionTone: vi.fn() },
}));

setupZenSheet();

it('Ctrl+S saves a subtask that was typed but not added', async () => {
  render(<App item={todo} />);
  typeStep(' Balcony ');
  await ctrlS();
  expect(isOpen()).toBe(false);
  expect(stored.items!.map(s => s.text)).toEqual(['Balcony']);
});

it('a pinned editor saves the typed subtask once', async () => {
  render(<App item={todo} />);
  fireEvent.click(screen.getByLabelText('Pin editor open after save'));
  typeStep('Balcony');
  await ctrlS();
  expect(isOpen()).toBe(true);
  act(() => screen.getByLabelText('New subtask').blur());
  await ctrlS();
  expect(stored.items!.map(s => s.text)).toEqual(['Balcony']);
});

it('a subtask with its text deleted is gone after saving', async () => {
  render(<App item={{ ...todo, items: [step('a'), step('b')] }} />);
  fireEvent.change(screen.getByLabelText('Subtask 1'), {
    target: { value: ' ' },
  });
  await ctrlS();
  expect(stored.items!.map(s => s.text)).toEqual(['b']);
});

it.each(['Escape', 'Close editor'])(
  '%s asks before a typed subtask is discarded',
  async how => {
    ask.mockResolvedValue(null);
    render(<App item={todo} />);
    typeStep('Balcony');
    if (how === 'Escape') await key({ key: 'Escape' });
    else
      await act(async () => void fireEvent.click(screen.getByLabelText(how)));
    expect(ask).toHaveBeenCalledOnce();
    expect(isOpen()).toBe(true);
  }
);

it('a typed subtask survives a crash', async () => {
  render(<App item={todo} />);
  typeStep('Balcony');
  cleanup();
  vi.setSystemTime(NOW + 1000);
  render(<App item={todo} />);
  expect(screen.getByLabelText('New subtask')).toHaveProperty(
    'value',
    'Balcony'
  );
  await ctrlS();
  expect(stored.items!.map(s => s.text)).toEqual(['Balcony']);
  expect(loadZenDraftJournal(undefined, 'a')).toBeNull();
});

const step = (id: string) => ({ id, text: id, done: false });
it('a recovered draft keeps what synced in, and what was removed stays removed', async () => {
  const file = (id: string) => ({
    id,
    name: id,
    size: 1,
    type: 'image/png',
    dataUrl: id.repeat(9),
  });
  const before = {
    ...todo,
    items: [step('one'), step('gone')],
    attachments: [file('f1'), file('f2')],
  } as TesseraItem;
  render(<App item={before} />);
  fireEvent.click(screen.getByLabelText('Remove subtask 2'));
  fireEvent.click(screen.getByLabelText('Remove f2'));
  typeStep('pc');
  cleanup();
  vi.setSystemTime(NOW + 1000);
  render(
    <App
      item={{
        ...before,
        tags: ['x', 'phone'],
        items: [...before.items!, step('phone')],
        attachments: [...before.attachments!, file('f3')] as never,
        updatedAt: NOW - 1000,
      }}
    />
  );
  // A second crash must not lose the base either.
  cleanup();
  render(<App item={stored} />);
  act(() => sync({ priority: 'high' }));
  await ctrlS();
  expect(stored.items!.map(s => s.text).sort()).toEqual(['one', 'pc', 'phone']);
  expect(files().sort()).toEqual(['f1', 'f3']);
  expect(stored.tags.sort()).toEqual(['phone', 'x']);
  expect(stored.priority).toBe('high');
});

it('discarded edits do not come back', async () => {
  render(<App item={todo} />);
  typeStep('Balcony');
  ask.mockResolvedValue({ value: '' });
  await act(async () => void fireEvent.click(screen.getByText('Open')));
  expect(ask).toHaveBeenCalledOnce();
  expect(screen.getByLabelText('New subtask')).toHaveProperty('value', '');
  expect(loadZenDraftJournal(undefined, 'a')).toBeNull();
});
