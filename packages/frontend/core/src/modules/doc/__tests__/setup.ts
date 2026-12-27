import {
  createORMClient,
  Framework,
  LiveData,
  YjsDBAdapter,
} from '@toeverything/infra';
import { Doc as YDoc } from 'yjs';

import { AFFiNE_WORKSPACE_DB_SCHEMA } from '../../db/schema';
import { WorkspaceDBService } from '../../db/services/db';
import { WorkspaceImpl } from '../../workspace/impls/workspace';
import { WorkspaceScope } from '../../workspace/scopes/workspace';
import { WorkspaceService } from '../../workspace/services/workspace';
import { configureDocModule, DocsService } from '..';

/** The real doc services over an empty workspace in memory. */
export function setup() {
  const rootYDoc = new YDoc({ guid: 'ws' });
  const docCollection = new WorkspaceImpl({ id: 'ws', rootDoc: rootYDoc });
  docCollection.meta.initialize();
  const workspace = {
    id: 'ws',
    flavour: 'local',
    rootYDoc,
    docCollection,
    engine: {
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
  const framework = new Framework();
  configureDocModule(framework);
  framework
    .scope(WorkspaceScope)
    .service(WorkspaceService, () => ({ workspace }) as never)
    .service(WorkspaceDBService, () => ({ db }) as never);
  const scope = framework
    .provider()
    .createScope(WorkspaceScope, {} as WorkspaceScope['props']);
  return { docs: scope.get(DocsService), docCollection };
}
