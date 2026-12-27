import { DebugLogger } from '@affine/debug';
import { DEFAULT_WORKSPACE_NAME } from '@affine/env/constant';

import type { WorkspacesService } from '../modules/workspace';

/**
 * Atlas fork: a new workspace starts EMPTY - no onboarding docs, no "First Folder",
 * no "How to use folder and Tags" tutorial. The user fills it themselves.
 * A blank name falls back to DEFAULT_WORKSPACE_NAME ("my-space").
 */
export async function createEmptyWorkspace(
  workspacesService: WorkspacesService,
  flavour: string,
  workspaceName: string
) {
  const name = workspaceName.trim() || DEFAULT_WORKSPACE_NAME;
  const meta = await workspacesService.create(flavour, async docCollection => {
    docCollection.meta.initialize();
    docCollection.doc.getMap('meta').set('name', name);
  });
  return { meta, defaultDocId: undefined as string | undefined };
}

const logger = new DebugLogger('createFirstAppData');

let firstAppDataPromise:
  | Promise<Awaited<ReturnType<typeof createEmptyWorkspace>>>
  | undefined;

/**
 * Creates the user's first local workspace with the name they typed on the
 * first-run prompt. Returns undefined when a workspace already exists.
 * Concurrent calls share one creation; a failed creation can be retried.
 */
export function createFirstAppData(
  workspacesService: WorkspacesService,
  workspaceName: string = DEFAULT_WORKSPACE_NAME
) {
  if (workspacesService.list.workspaces$.value.length > 0) {
    return;
  }

  firstAppDataPromise ??= createEmptyWorkspace(
    workspacesService,
    'local',
    workspaceName
  ).finally(() => {
    firstAppDataPromise = undefined;
  });

  return firstAppDataPromise.then(({ meta }) => {
    logger.info('create first workspace', meta.id);
    return { meta };
  });
}
