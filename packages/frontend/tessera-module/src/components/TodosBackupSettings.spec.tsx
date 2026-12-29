// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { createInitialSnapshot, type TesseraSnapshot } from '@tessera/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { TodosProvider, useTodosContext } from '../hooks/useTodosSync';
import {
  idbGetBlob,
  idbSaveBlob,
  idbSet,
  idbWritesDone,
} from '../services/idbStore';
import {
  SNAPSHOT_STORAGE_KEY,
  SYNC_STATE_STORAGE_KEY,
  saveSnapshot,
} from '../services/storage';
import { TodosBackupSettings } from './TodosBackupSettings';

const demo = createInitialSnapshot(1_700_000_000_000);
const todos = (...titles: string[]): TesseraSnapshot => ({
  ...demo,
  updatedAt: Date.now(),
  items: titles.map((title, i) => ({
    ...demo.items[0]!,
    id: title,
    key: `T-${i + 1}`,
    title,
    updatedAt: Date.now(),
  })),
});
const settle = () =>
  act(() => new Promise(resolve => setTimeout(resolve, 150)));

let titles: string[] = [];
const Titles = () => {
  const { snapshot } = useTodosContext();
  titles = snapshot.items.filter(i => !i.deletedAt).map(i => i.title);
  return null;
};
const toast = vi.fn();
const saved: { name: string; blob: Blob }[] = [];
const host = window as {
  __AFFINE_NATIVE_FILE_SAVER__?: (blob: Blob, name: string) => Promise<void>;
};

/** A device with these todos, and the settings open on it. */
async function open(snapshot: TesseraSnapshot) {
  await idbWritesDone();
  localStorage.clear();
  await idbSet(SNAPSHOT_STORAGE_KEY, null);
  await idbSet(SYNC_STATE_STORAGE_KEY, null);
  saveSnapshot(snapshot);
  const view = render(
    <TodosProvider>
      <Titles />
      <TodosBackupSettings onShowToast={toast} />
    </TodosProvider>
  );
  await settle();
  return view;
}
async function choose(name: string, text: string) {
  fireEvent.change(screen.getByLabelText('Todos backup file'), {
    target: { files: [new File([text], name)] },
  });
  await settle();
}

beforeEach(() => {
  toast.mockClear();
  saved.length = 0;
  // Todos is not open: the settings have to do this alone.
  host.__AFFINE_NATIVE_FILE_SAVER__ = async (blob, name) => {
    saved.push({ blob, name });
  };
});
afterEach(cleanup);

it('exports the todos with their files, and another device reads them back', async () => {
  const mine = todos('Call Ann', 'Buy milk');
  mine.items[0]!.attachments = [
    { id: 'p', name: 'p.txt', size: 2, type: 'text/plain', blobHash: 'h1' },
  ] as never;
  await idbSaveBlob('h1', 'data:text/plain;base64,aGk=');
  const pc = await open(mine);
  fireEvent.click(screen.getByRole('button', { name: 'Export todos' }));
  await settle();
  expect(saved[0]!.name).toMatch(/^atlas-wiki-todos-\d{8}-\d{6}\.json$/);
  const file = await saved[0]!.blob.text();
  expect(JSON.parse(file).blobs).toEqual({ h1: 'data:text/plain;base64,aGk=' });
  pc.unmount();

  await open(todos('Already here'));
  await choose('backup.json', file.replaceAll('h1', 'h2'));
  expect(titles).toEqual(['Already here']);
  screen.getByText(/Replace the 1 todo you have now with the 2 todos/);
  fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
  await settle();
  expect(titles).toEqual(['Call Ann', 'Buy milk']);
  expect(await idbGetBlob('h2')).toBe('data:text/plain;base64,aGk=');
  expect(toast).toHaveBeenCalledWith('2 todos imported');
});

it('changes nothing for a wrong file or after Cancel', async () => {
  await open(todos('Already here'));
  for (const text of ['', 'no json', '{"a":1}', '[]', '{"items":[{}]}']) {
    await choose('wrong.json', text);
    screen.getByText('"wrong.json" is not a todos backup. Nothing changed.');
  }
  await choose('backup.json', JSON.stringify(todos('Other')));
  expect(screen.queryByText(/is not a todos backup/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await settle();
  expect(titles).toEqual(['Already here']);
});

it('says so when the file cannot be saved', async () => {
  host.__AFFINE_NATIVE_FILE_SAVER__ = async () => {
    throw new Error('No space left');
  };
  await open(todos('A'));
  fireEvent.click(screen.getByRole('button', { name: 'Export todos' }));
  await settle();
  screen.getByText('The todos could not be exported. No space left');
});
