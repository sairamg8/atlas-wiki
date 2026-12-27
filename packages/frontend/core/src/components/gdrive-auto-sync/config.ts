import type { GDriveAccount } from '@affine/core/modules/gdrive-account';
import * as gdriveConfig from '@affine/core/modules/workspace-engine/impls/gdrive-config';
import * as gdriveNbstore from '@affine/nbstore/gdrive';

/** Drive sync settings for this device, wrapped for optional (test) stubs. */
export const getGDriveSyncEnabled = (id: string) =>
  gdriveConfig.getGDriveSyncEnabled(id);
export const setGDriveSyncEnabled = (id: string, enabled: boolean) =>
  gdriveConfig.setGDriveSyncEnabled?.(id, enabled);
export const setGDriveAccountActive = (
  active: boolean,
  email?: string | null
) => gdriveConfig.setGDriveAccountActive?.(active, email);
export const getPendingDeletedWorkspaces = (email?: string | null) =>
  gdriveConfig.getPendingDeletedWorkspaces?.(email) ?? {};
export const removePendingDeletedWorkspace = (
  id: string,
  email?: string | null
) => gdriveConfig.removePendingDeletedWorkspace?.(id, email);
export const cancelPendingDeletedWorkspace = (id: string) =>
  gdriveConfig.cancelPendingDeletedWorkspace?.(id);
export const getPendingWorkspaceName = (id: string) =>
  gdriveConfig.getPendingWorkspaceName?.(id) ?? null;
export const setPendingWorkspaceName = (id: string, name: string | null) =>
  gdriveConfig.setPendingWorkspaceName?.(id, name);
export const getPendingDeletedDocs = (email?: string | null) =>
  gdriveConfig.getPendingDeletedDocs?.(email) ?? {};
export const removePendingDeletedDoc = (
  wsId: string,
  docId: string,
  email?: string | null
) => gdriveConfig.removePendingDeletedDoc?.(wsId, docId, email);

export const client = (api: GDriveAccount) =>
  new gdriveNbstore.DriveClient({
    getAccessToken: force => api.getAccessToken(force),
  });

/** The workspace open in this window, from a /workspace/<id>/... URL. */
export function currentWorkspaceId() {
  return /\/workspace\/([^/]+)/.exec(window.location.pathname)?.[1] ?? null;
}
