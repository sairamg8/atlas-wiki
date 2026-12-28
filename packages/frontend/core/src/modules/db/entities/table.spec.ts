import {
  createIdentifier,
  createORMClient,
  Framework,
  YjsDBAdapter,
} from '@toeverything/infra';
import { Subject } from 'rxjs';
import { expect, test } from 'vitest';
import { Doc as YDoc } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../schema';
import { WorkspaceDBTable } from './table';

test('a table is loading until the storage worker has answered', () => {
  const docState$ = new Subject<{ loaded: boolean }>();
  const FakeWorkspace = createIdentifier<object>('FakeWorkspace');
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => new YDoc({ guid }),
    })
  );
  const framework = new Framework();
  framework
    .impl(FakeWorkspace, {
      workspace: { engine: { doc: { docState$: () => docState$ } } },
    })
    .entity(WorkspaceDBTable, [FakeWorkspace as never]);
  const table = framework.provider().createEntity(WorkspaceDBTable, {
    table: db.habits as never,
    storageDocId: 'db$habits',
  });

  const seen: boolean[] = [];
  const subscription = table.isLoading$.subscribe(v => void seen.push(v));
  docState$.next({ loaded: false });
  docState$.next({ loaded: true });
  expect(seen[0]).toBe(true);
  expect(seen.at(-1)).toBe(false);
  subscription.unsubscribe();
});
