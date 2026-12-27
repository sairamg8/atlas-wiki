import 'fake-indexeddb/auto';

import { firstValueFrom, of } from 'rxjs';
import { expect, test } from 'vitest';

import { DocFrontend } from '../frontend/doc';
import { IndexedDBDocStorage } from '../impls/idb';
import { type DocSync, DocSyncImpl } from '../sync/doc';

test.each([
  ['invalid_binary', 'A document on Google Drive cannot be read'],
  ['Drive is full', 'Drive is full'],
])('a sync error is shown in words: %s', async (message, shown) => {
  const storage = new IndexedDBDocStorage({
    id: 'ws1',
    flavour: 'a',
    type: 'workspace',
  });
  const dummy = DocSyncImpl.dummy;
  const sync = Object.assign(Object.create(dummy) as DocSync, {
    state$: of({ errorMessage: message }),
    docState$: () => of({ errorMessage: message }),
  });
  const frontend = new DocFrontend(storage, sync);
  const states = [frontend.state$, frontend.docState$('doc')];
  for (const state$ of states) {
    const { syncErrorMessage } = await firstValueFrom<{
      syncErrorMessage: string | null;
    }>(state$);
    expect(syncErrorMessage).toContain(shown);
  }
});
