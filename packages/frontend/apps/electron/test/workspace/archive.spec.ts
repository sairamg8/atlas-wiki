import path from 'node:path';

import { DocStorage } from '@affine/native';
import { universalId } from '@affine/nbstore';
import fs from 'fs-extra';
import { v4 } from 'uuid';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Doc as YDoc, encodeStateAsUpdate } from 'yjs';

const appData = path.join(__dirname, 'tmp-archive');
const archive = path.join(appData, 'deleted-workspaces');
const local = path.join(appData, 'workspaces', 'local');

vi.doMock('@affine/electron/helper/main-rpc', () => ({
  mainRPC: { getPath: async () => appData },
}));

const { getDeletedWorkspaces, recoverBackupWorkspace, trashWorkspace } =
  await import('@affine/electron/helper/workspace/handlers');
const { getDocStoragePool, nbstoreHandlers } =
  await import('@affine/electron/helper/nbstore');

beforeEach(() => fs.remove(appData));
afterEach(() => fs.remove(appData));

const space = (id: string) =>
  universalId({ peer: 'local', type: 'workspace', id });

/** A workspace file with some pages of data. */
async function write(dir: string, id: string, name: string) {
  const file = path.join(dir, id, 'storage.db');
  await fs.ensureDir(path.dirname(file));
  const pool = getDocStoragePool();
  await pool.connect(space(id), file);
  await pool.setSpaceId(space(id), id);
  const root = new YDoc();
  root.getMap('meta').set('name', name);
  root.getMap('meta').set('pages', [{ id: 'page' }]);
  await pool.pushUpdate(space(id), id, encodeStateAsUpdate(root));
  for (let i = 0; i < 20; i++) {
    const doc = new YDoc();
    doc.getText('t').insert(0, `${i} `.repeat(3000));
    await pool.pushUpdate(space(id), 'doc' + i, encodeStateAsUpdate(doc));
  }
  await pool.checkpoint(space(id));
  await pool.disconnect(space(id));
  return file;
}

const names = async () =>
  (await getDeletedWorkspaces()).items.map(item => item.name).sort();

test('without any deleted workspace the list is empty', async () => {
  expect(await names()).toEqual([]);
});

test('a folder without a database does not hide the other archived workspaces', async () => {
  await write(archive, v4(), 'Kept');
  await fs.ensureDir(path.join(archive, 'nothing-inside'));
  expect(await names()).toEqual(['Kept']);
});

test('a damaged archived workspace is listed, so it can be deleted', async () => {
  await write(archive, v4(), 'Kept');
  await fs.outputFile(path.join(archive, 'bad', 'storage.db'), 'no database');
  expect(await names()).toEqual(['Kept', 'Unreadable workspace']);
});

test('enabling an archive damaged in the middle leaves no half workspace', async () => {
  const id = v4();
  const file = await write(archive, id, 'Broken');
  const bytes = await fs.readFile(file);
  await fs.writeFile(file, bytes.fill(0, 40960, bytes.length - 4096));
  // The start of the file is whole, so only the copy finds out.
  expect(await new DocStorage(file).validate()).toBe(true);
  await expect(recoverBackupWorkspace(id)).rejects.toThrow(/malformed/);
  expect(await fs.readdir(local).catch(() => [])).toEqual([]);
});

test('an old workspace deleted today is archived with the date of today', async () => {
  const id = v4();
  const file = await write(local, id, 'Old');
  const lastYear = new Date(Date.now() - 365 * 864e5);
  await fs.utimes(file, lastYear, lastYear);
  await trashWorkspace(space(id));
  const [item] = (await getDeletedWorkspaces()).items;
  expect(item.name).toBe('Old');
  expect(Date.now() - item.updatedAt.getTime()).toBeLessThan(60_000);
});

test('two tabs can open the same workspace at the same moment', async () => {
  const id = space(v4());
  await Promise.all([nbstoreHandlers.connect(id), nbstoreHandlers.connect(id)]);
  expect(await nbstoreHandlers.getDocClocks(id)).toEqual([]);
  await nbstoreHandlers.disconnect(id);
  await nbstoreHandlers.connect(id);
  await nbstoreHandlers.disconnect(id);
});
