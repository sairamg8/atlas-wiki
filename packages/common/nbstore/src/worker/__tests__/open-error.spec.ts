import 'fake-indexeddb/auto';

import { OpClient, OpConsumer } from '@toeverything/infra/op';
import { openDB } from 'idb';
import { firstValueFrom } from 'rxjs';
import { filter } from 'rxjs/operators';
import { expect, test } from 'vitest';

import { idbStorages } from '../../impls/idb';
import { StoreManagerClient } from '../client';
import { StoreManagerConsumer } from '../consumer';
import type { WorkerManagerOps } from '../ops';

test('tells the page that a newer version saved the data', async () => {
  const opts = { flavour: 'local', type: 'workspace' as const, id: 'newer' };
  (await openDB('local:workspace:newer', 999)).close();

  const { port1, port2 } = new MessageChannel();
  const consumer = new OpConsumer<WorkerManagerOps>(port2);
  new StoreManagerConsumer(idbStorages).bindConsumer(consumer);
  const client = new StoreManagerClient(new OpClient<WorkerManagerOps>(port1));
  const { store, dispose } = client.open('newer', {
    local: { doc: { name: 'IndexedDBDocStorage', opts } },
    remotes: {},
  });
  try {
    const error = await firstValueFrom(
      store.openError$.pipe(filter(value => value !== null))
    );
    // Browsers also name both versions: "less than the existing version (999)".
    expect(error).toContain('version');
  } finally {
    dispose();
    consumer.destroy();
    port1.close();
    port2.close();
  }
});
