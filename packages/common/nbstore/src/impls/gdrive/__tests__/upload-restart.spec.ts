import 'fake-indexeddb/auto';

import { expect, it, vi } from 'vitest';

import { DriveClient } from '../drive-client';
import { FakeDrive } from './fake-drive';
import { numberedBytes } from './helpers';

const MB = 1024 * 1024;

it('a large file goes on after a restart of the app', async () => {
  const drive = new FakeDrive();
  const data = numberedBytes(10 * MB);
  const upload = (signal?: AbortSignal) =>
    // A new client knows only what the device kept.
    new DriveClient({
      getAccessToken: async () => 't',
      fetch: drive.fetch,
    }).upload({ name: 'film', parentId: 'root' }, data, signal);

  const quit = new AbortController();
  drive.uploads.nextChunks = ['ok', 'lost'];
  const cut = expect(upload(quit.signal)).rejects.toThrow('quit');
  await vi.waitFor(() => expect(drive.uploads.nextChunks).toEqual([]));
  quit.abort(new Error('quit'));
  await cut;

  const before = drive.uploads.puts.length;
  const { id } = await upload();
  const sent = drive.uploads.puts.slice(before).map(put => put.bytes);
  expect(sent).toEqual([0, 4 * MB, 2 * MB]);
  expect(Buffer.compare(drive.files.get(id)!.data, data)).toBe(0);

  // Done: the same file once more is a new upload.
  expect(drive.uploads.opened).toBe(1);
  await upload();
  expect(drive.uploads.opened).toBe(2);
});
