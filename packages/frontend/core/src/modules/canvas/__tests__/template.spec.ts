import {
  createORMClient,
  Framework,
  LiveData,
  YjsDBAdapter,
} from '@toeverything/infra';
import { expect, test } from 'vitest';
import { Doc as YDoc } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../../db/schema';
import { WorkspaceDBService } from '../../db/services/db';
import { configureDocModule, DocsService } from '../../doc';
import { FolderStore } from '../../organize/stores/folder';
import { WorkspaceImpl } from '../../workspace/impls/workspace';
import { WorkspaceScope } from '../../workspace/scopes/workspace';
import { WorkspaceService } from '../../workspace/services/workspace';
import { CanvasService, configureCanvasModule } from '..';

/** The real doc and canvas services over an empty workspace in memory. */
function setup() {
  const rootYDoc = new YDoc({ guid: 'ws' });
  const docCollection = new WorkspaceImpl({ id: 'ws', rootDoc: rootYDoc });
  docCollection.meta.initialize();
  const workspace = {
    id: 'ws',
    flavour: 'local',
    rootYDoc,
    docCollection,
    engine: {
      usesWorkspaceState: false,
      doc: {
        addPriority: () => () => {},
        waitForDocLoaded: async () => {},
        docState$: () => new LiveData({ synced: true }),
      },
      indexer: { addPriority: () => () => {} },
    },
  };
  const Client = createORMClient(AFFiNE_WORKSPACE_DB_SCHEMA);
  const db = new Client(
    new YjsDBAdapter(AFFiNE_WORKSPACE_DB_SCHEMA, {
      getDoc: guid => new YDoc({ guid }),
    })
  );
  Object.assign(db.folders, { isLoading$: new LiveData(false) });
  const framework = new Framework();
  configureDocModule(framework);
  configureCanvasModule(framework);
  framework
    .scope(WorkspaceScope)
    .service(WorkspaceService, () => ({ workspace }) as never)
    .service(WorkspaceDBService, () => ({ db }) as never)
    .store(FolderStore, [WorkspaceDBService]);
  const scope = framework
    .provider()
    .createScope(WorkspaceScope, {} as WorkspaceScope['props']);
  return { docs: scope.get(DocsService), canvases: scope.get(CanvasService) };
}

test('a page made from a canvas template stays a page', async () => {
  const { docs, canvases } = setup();
  const template = canvases.createCanvas({ title: 'Board' });
  template.setProperty('isTemplate', true);
  template.setProperty('edgelessColorTheme', 'dark');

  const page = docs.createDoc({ title: 'My page', primaryMode: 'page' });
  await docs.duplicateFromTemplate(template.id, page.id);
  const created = await docs.duplicateFromTemplate(template.id);

  expect(canvases.isCanvas(template.id)).toBe(true);
  expect(canvases.isCanvas(page.id)).toBe(false);
  expect(canvases.isCanvas(created)).toBe(false);
  // Other settings of the template are still taken over.
  expect(page.getProperties().edgelessColorTheme).toBe('dark');
});
