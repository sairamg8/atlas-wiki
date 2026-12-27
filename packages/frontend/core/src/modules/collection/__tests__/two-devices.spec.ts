import { Framework } from '@toeverything/infra';
import { firstValueFrom } from 'rxjs';
import { describe, expect, test } from 'vitest';
import { applyUpdate, Doc as YDoc, encodeStateAsUpdate } from 'yjs';

import { WorkspaceService } from '../../workspace';
import { CollectionStore } from '../stores/collection';

function device(from?: YDoc) {
  const rootYDoc = new YDoc();
  if (from) applyUpdate(rootYDoc, encodeStateAsUpdate(from));
  const framework = new Framework();
  framework
    .service(WorkspaceService, {
      workspace: { rootYDoc },
    } as unknown as WorkspaceService)
    .store(CollectionStore, [WorkspaceService]);
  const store = framework.provider().get(CollectionStore);
  const names = async () =>
    (await firstValueFrom(store.watchCollectionMetas()))
      .map(c => c.name)
      .sort();
  const info = async (id: string) =>
    await firstValueFrom(store.watchCollectionInfo(id));
  return { rootYDoc, store, names, info };
}

type Device = ReturnType<typeof device>;

function sync(a: Device, b: Device) {
  applyUpdate(a.rootYDoc, encodeStateAsUpdate(b.rootYDoc));
  applyUpdate(b.rootYDoc, encodeStateAsUpdate(a.rootYDoc));
}

function shared() {
  const a = device();
  const id = a.store.createCollection({ name: 'old', allowList: ['d1', 'd2'] });
  return { a, b: device(a.rootYDoc), id };
}

const filters = [
  { type: 'system', key: 'favorite', method: 'is', value: 'true' },
];

describe('collections changed on two devices while both are offline', () => {
  test('both make the very first collection', async () => {
    const [a, b] = [device(), device()];
    a.store.createCollection({ name: 'from a' });
    b.store.createCollection({ name: 'from b' });
    sync(a, b);
    expect(await a.names()).toEqual(['from a', 'from b']);
    expect(await b.names()).toEqual(['from a', 'from b']);
  });

  test('both make one more collection', async () => {
    const { a, b } = shared();
    a.store.createCollection({ name: 'from a' });
    b.store.createCollection({ name: 'from b' });
    sync(a, b);
    expect(await a.names()).toEqual(['from a', 'from b', 'old']);
    expect(await b.names()).toEqual(['from a', 'from b', 'old']);
  });

  test('one renames it, the other one changes its docs and rules', async () => {
    const { a, b, id } = shared();
    a.store.updateCollectionInfo(id, { name: 'new' });
    b.store.updateCollectionInfo(id, { allowList: ['d2', 'd3'] });
    b.store.updateCollectionInfo(id, { rules: { filters } });
    sync(a, b);
    for (const x of [a, b]) {
      expect(await x.names()).toEqual(['new']);
      expect(await x.info(id)).toMatchObject({
        name: 'new',
        allowList: ['d2', 'd3'],
        rules: { filters },
      });
    }
  });

  test('both add a doc and one takes a doc out', async () => {
    const { a, b, id } = shared();
    a.store.updateCollectionInfo(id, { allowList: ['d1', 'd2', 'a'] });
    b.store.updateCollectionInfo(id, { allowList: ['d2', 'b'] });
    sync(a, b);
    const docs = async (x: Device) => (await x.info(id))?.allowList.toSorted();
    expect(await docs(a)).toEqual(['a', 'b', 'd2']);
    expect(await docs(b)).toEqual(['a', 'b', 'd2']);
    // The next change makes one entry of the two again.
    a.store.updateCollectionInfo(id, { name: 'later' });
    sync(a, b);
    expect(await b.names()).toEqual(['later']);
    expect(await docs(b)).toEqual(['a', 'b', 'd2']);
  });

  test('a collection changed on both can be deleted', async () => {
    const { a, b, id } = shared();
    a.store.updateCollectionInfo(id, { name: 'a' });
    b.store.updateCollectionInfo(id, { name: 'b' });
    sync(a, b);
    a.store.deleteCollection(id);
    sync(a, b);
    expect(await a.names()).toEqual([]);
    expect(await b.names()).toEqual([]);
  });

  test('a dialog that was open meanwhile only saves what was changed in it', async () => {
    const { a, b, id } = shared();
    const opened = (await a.info(id))!;
    b.store.updateCollectionInfo(id, {
      name: 'from b',
      allowList: ['d1', 'd2', 'b'],
    });
    sync(a, b);
    a.store.updateCollectionInfo(
      id,
      { ...opened, allowList: ['d1', 'd2', 'a'] },
      opened
    );
    expect(await a.info(id)).toMatchObject({
      name: 'from b',
      allowList: ['d1', 'd2', 'b', 'a'],
    });
  });
});
