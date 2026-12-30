import { type Framework } from '@toeverything/infra';

import { ServersService } from '../cloud/services/servers';
import { GlobalState } from '../storage';
import { WorkspaceFlavoursProvider } from '../workspace';
import { CloudWorkspaceFlavoursProvider } from './impls/cloud';
import {
  bindNativeLocalWorkspaceDelete,
  isRemoteWorkspaceDeleted,
  LOCAL_WORKSPACE_CHANGED_BROADCAST_CHANNEL_KEY,
  LocalWorkspaceFlavoursProvider,
  markRemoteWorkspaceDeleted,
  setLocalWorkspaceIds,
} from './impls/local';

export {
  bindNativeLocalWorkspaceDelete,
  isRemoteWorkspaceDeleted,
  LOCAL_WORKSPACE_CHANGED_BROADCAST_CHANNEL_KEY,
  markRemoteWorkspaceDeleted,
};
export { base64ToUint8Array, uint8ArrayToBase64 } from './utils/base64';

export function configureBrowserWorkspaceFlavours(framework: Framework) {
  framework
    .impl(WorkspaceFlavoursProvider('LOCAL'), LocalWorkspaceFlavoursProvider)
    .impl(WorkspaceFlavoursProvider('CLOUD'), CloudWorkspaceFlavoursProvider, [
      GlobalState,
      ServersService,
    ]);
}

/**
 * a hack for directly add local workspace to workspace list
 * Used after copying sqlite database file to appdata folder
 */
export function _addLocalWorkspace(id: string) {
  setLocalWorkspaceIds(ids => (ids.includes(id) ? ids : [...ids, id]));
}
