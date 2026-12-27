import 'fake-indexeddb/auto';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { FakeDrive } from './fake-drive';
import { closeAll, device } from './helpers';

afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
});

const blob = { key: 'hash', data: new Uint8Array([1, 2]), mime: 'image/png' };
const copies = (drive: FakeDrive) =>
  [...drive.files.values()].filter(file => file.name === blob.key).length;

async function twoDevices() {
  const drive = new FakeDrive();
  const a = await device(drive, 'a');
  const b = await device(drive, 'b');
  const fullPoll = (d: typeof a) => d.doc.connection.pollNow(undefined, true);
  return { drive, a, b, fullPoll };
}

describe('GDrive attachments: permanent delete', () => {
  it('removes every copy when two devices uploaded at once', async () => {
    const { drive, a, b, fullPoll } = await twoDevices();
    await Promise.all([a.blob.set(blob), b.blob.set(blob)]);
    expect(copies(drive)).toBe(2);
    await a.blob.delete(blob.key, true);
    expect(copies(drive)).toBe(0);
    await fullPoll(a);
    await fullPoll(b);
    expect(await a.blob.list()).toEqual([]);
    expect(await b.blob.list()).toEqual([]);
    expect(await a.blob.get(blob.key)).toBeNull();
    expect(await b.blob.get(blob.key)).toBeNull();
  });

  it('removes a copy this device has not seen yet', async () => {
    const { drive, a, b } = await twoDevices();
    await b.blob.set(blob);
    await a.blob.delete(blob.key, true);
    expect(copies(drive)).toBe(0);
  });

  it('waits for its own upload of the same blob', async () => {
    const { drive, a } = await twoDevices();
    const upload = a.blob.set(blob);
    await a.blob.delete(blob.key, true);
    await upload;
    expect(copies(drive)).toBe(0);
    expect(await a.blob.list()).toEqual([]);
  });

  it('can be retried after it failed halfway', async () => {
    const { drive, a, b } = await twoDevices();
    await Promise.all([a.blob.set(blob), b.blob.set(blob)]);
    const { client } = a.doc.connection.inner;
    const real = client.delete.bind(client);
    vi.spyOn(client, 'delete')
      .mockImplementationOnce(real)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(a.blob.delete(blob.key, true)).rejects.toThrow('Failed');
    expect(copies(drive)).toBe(1);
    await a.blob.delete(blob.key, true);
    expect(copies(drive)).toBe(0);
  });

  it('is not undone by a listing that started before it', async () => {
    const { a } = await twoDevices();
    await a.blob.set(blob);
    const { client } = a.doc.connection.inner;
    const real = client.list.bind(client);
    let release = () => {};
    const held = new Promise<void>(resolve => (release = resolve));
    const list = vi.spyOn(client, 'list').mockImplementation(async (...q) => {
      const files = await real(...q);
      await held;
      return files;
    });
    const poll = a.poll();
    list.mockImplementation(real);
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(3));
    await a.blob.delete(blob.key, true);
    release();
    await poll;
    expect(await a.blob.list()).toEqual([]);
  });

  it('keeps a soft-deleted blob', async () => {
    const { drive, a } = await twoDevices();
    await a.blob.set(blob);
    await a.blob.delete(blob.key, false);
    expect(copies(drive)).toBe(1);
  });
});

describe('GDrive attachments: deleted and uploaded again', () => {
  async function reuploaded() {
    const t = await twoDevices();
    await t.a.blob.set(blob);
    await t.b.poll();
    await t.a.blob.delete(blob.key, true);
    await t.a.blob.set(blob);
    return t;
  }

  it('opens on the first read after a full listing', async () => {
    const { b, fullPoll } = await reuploaded();
    await fullPoll(b);
    const download = vi.spyOn(b.doc.connection.inner.client, 'download');
    expect((await b.blob.get(blob.key))?.data).toEqual(blob.data);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('opens on the first read before any new listing', async () => {
    const { b } = await reuploaded();
    expect((await b.blob.get(blob.key))?.data).toEqual(blob.data);
  });

  it('opens on the first read after an incremental listing', async () => {
    const { b } = await reuploaded();
    await b.poll();
    expect((await b.blob.get(blob.key))?.data).toEqual(blob.data);
  });

  it('keeps an upload made while a full listing runs', async () => {
    const { a, fullPoll } = await twoDevices();
    const { client } = a.doc.connection.inner;
    const real = client.list.bind(client);
    let release = () => {};
    const held = new Promise<void>(resolve => (release = resolve));
    const list = vi.spyOn(client, 'list').mockImplementation(async (...q) => {
      const files = await real(...q);
      await held;
      return files;
    });
    const poll = fullPoll(a);
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(3));
    await a.blob.set(blob);
    release();
    await poll;
    expect((await a.blob.list()).map(entry => entry.key)).toEqual([blob.key]);
  });
});
