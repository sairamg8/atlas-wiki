import type { GDriveAccount } from '@affine/core/modules/gdrive-account';
import {
  type WorkspaceMetadata,
  WorkspacesService,
} from '@affine/core/modules/workspace';
import { isRemoteWorkspaceDeleted } from '@affine/core/modules/workspace-engine';
import * as gdriveNbstore from '@affine/nbstore/gdrive';
import { useLiveData, useService } from '@toeverything/infra';
import { useEffect, useRef } from 'react';

import {
  client,
  getGDriveSyncEnabled,
  getPendingDeletedWorkspaces,
  getPendingWorkspaceName,
  setGDriveSyncEnabled,
  setPendingWorkspaceName,
} from './config';

/** Guards partial test stubs that omit `profile$` on `getProfile()`. */
export const SyncWorkspaceMetadataGuard = ({
  api,
  meta,
  inventory,
}: {
  api: GDriveAccount;
  meta: WorkspaceMetadata;
  inventory: gdriveNbstore.DriveWorkspaceStates | null;
}) => {
  const workspacesService = useService(WorkspacesService);
  const profile = workspacesService.getProfile(meta);
  if (!profile?.profile$ || !profile.isLoading$) {
    return null;
  }
  return <SyncWorkspaceMetadata api={api} meta={meta} inventory={inventory} />;
};

/**
 * Keeps Google Drive sync enabled and mirrors workspace renames onto the Drive
 * folder metadata in-place (reconfiguring the worker store without reloading).
 */
const SyncWorkspaceMetadata = ({
  api,
  meta,
  inventory,
}: {
  api: GDriveAccount;
  meta: WorkspaceMetadata;
  inventory: gdriveNbstore.DriveWorkspaceStates | null;
}) => {
  const workspacesService = useService(WorkspacesService);
  const profile = workspacesService.getProfile(meta);
  const info = useLiveData(profile.profile$);
  const loading = useLiveData(profile.isLoading$);
  const lastSyncedName = useRef<string | null>(null);
  const lastName = useRef<string | null>(null);

  useEffect(() => {
    profile.revalidate?.();
  }, [profile]);

  useEffect(() => {
    if (
      getPendingDeletedWorkspaces()[meta.id] ||
      isRemoteWorkspaceDeleted?.(meta.id)
    ) {
      return;
    }
    if (!getGDriveSyncEnabled(meta.id)) {
      setGDriveSyncEnabled(meta.id, true);
      workspacesService.reconfigureWorkspace?.(meta).catch(console.error);
    }
  }, [meta, workspacesService]);

  useEffect(() => {
    if (
      loading ||
      !info?.name ||
      getPendingDeletedWorkspaces()[meta.id] ||
      isRemoteWorkspaceDeleted?.(meta.id)
    ) {
      return;
    }
    const name = info.name;
    // Kept until Drive has it, also over a restart: it can be given offline.
    if (lastName.current !== null && lastName.current !== name) {
      setPendingWorkspaceName(meta.id, name);
    }
    lastName.current = name;
    if (lastSyncedName.current === name) return;
    if (!inventory || inventory.deletedIds.includes(meta.id)) return;
    const isInitialSync =
      lastSyncedName.current === null &&
      getPendingWorkspaceName(meta.id) !== name;
    lastSyncedName.current = name;
    if (isInitialSync) {
      // Reuse the account listing. A stale local profile must not rename a
      // folder while the remote workspace root is still downloading.
      const existing = inventory.active.find(ws => ws.id === meta.id);
      if (existing?.name && existing.name !== meta.id) return;
    }
    gdriveNbstore
      .setDriveWorkspaceName?.(client(api), meta.id, name)
      ?.then(() => {
        if (getPendingWorkspaceName(meta.id) === name) {
          setPendingWorkspaceName(meta.id, null);
        }
      })
      .catch((error: unknown) => {
        if (lastSyncedName.current === name) {
          lastSyncedName.current = null;
        }
        console.error('Google Drive: could not name workspace folder', error);
      });
  }, [api, info, inventory, loading, meta]);

  return null;
};
