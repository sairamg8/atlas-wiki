import {
  createORMClient,
  Framework,
  LiveData,
  YjsDBAdapter,
} from '@toeverything/infra';
import { expect, test } from 'vitest';
import { applyUpdate, Doc, encodeStateAsUpdate } from 'yjs';

import { AFFiNE_WORKSPACE_USERDATA_DB_SCHEMA as schema } from '../../db/schema';
import { WorkspaceDBService } from '../../db/services/db';
import { TemplateDocSettingStore } from './setting';

function device() {
  const doc = new Doc();
  const Client = createORMClient(schema);
  const db = new Client(new YjsDBAdapter(schema, { getDoc: () => doc }));
  const framework = new Framework();
  framework
    .service(
      WorkspaceDBService,
      () => ({ userdataDB$: new LiveData(db) }) as never
    )
    .store(TemplateDocSettingStore, [WorkspaceDBService]);
  const store = framework.provider().get(TemplateDocSettingStore);
  return { doc, db, store };
}

test('offline page and journal changes merge, including clearing a legacy template', () => {
  const a = device();
  const b = device();
  a.db.settings.create({
    key: 'templateDoc',
    value: { pageTemplateId: 'old', enablePageTemplate: true },
  });
  applyUpdate(b.doc, encodeStateAsUpdate(a.doc));
  expect(b.store.watchSettingKey('pageTemplateId').value).toBe('old');
  a.store.updateSetting('pageTemplateId', undefined);
  b.store.updateSetting('journalTemplateId', 'daily');
  applyUpdate(b.doc, encodeStateAsUpdate(a.doc));
  applyUpdate(a.doc, encodeStateAsUpdate(b.doc));
  for (const { store } of [a, b]) {
    expect(store.watchSettingKey('pageTemplateId').value).toBeUndefined();
    expect(store.watchSettingKey('journalTemplateId').value).toBe('daily');
    expect(store.watchSettingKey('enablePageTemplate').value).toBe(true);
  }
});
