import { notify } from '@affine/component';
import type { GDriveAccount } from '@affine/core/modules/gdrive-account';
import {
  type WorkspaceMetadata,
  WorkspaceProfileCacheStore,
  WorkspacesService,
} from '@affine/core/modules/workspace';
import {
  _addLocalWorkspace,
  LOCAL_WORKSPACE_CHANGED_BROADCAST_CHANNEL_KEY,
  markRemoteWorkspaceDeleted,
} from '@affine/core/modules/workspace-engine';
import { addWorkspaceToAccount } from '@affine/core/modules/workspace-engine/impls/gdrive-accounts';
import { hasUnsentDocs } from '@affine/core/modules/workspace-engine/impls/unsent-docs';
import * as gdriveNbstore from '@affine/nbstore/gdrive';
import { useService } from '@toeverything/infra';
import { useEffect, useRef, useState } from 'react';

import {
  cancelPendingDeletedWorkspace,
  client,
  currentWorkspaceId,
  getGDriveSyncEnabled,
  getPendingDeletedDocs,
  getPendingDeletedWorkspaces,
  removePendingDeletedDoc,
  removePendingDeletedWorkspace,
  setGDriveAccountActive,
  setGDriveSyncEnabled,
} from './config';
import { describeError, type Report } from './prefetch';

/** Re-read the Drive's workspace list this often (new or deleted ones from other devices). */
const RELIST_EVERY_MS = 60 * 1000;

/**
 * On sign-in (and on start while signed in), then every RELIST_EVERY_MS:
 * 1) flush any locally queued workspace deletion tombstones to Google Drive,
 * 2) delete local workspaces that another device tombstoned on Google Drive,
 * 3) add new active workspaces created on other devices.
 */
export function usePullDriveWorkspaces(
  api: GDriveAccount | null,
  signedIn: boolean,
  accountEmail: string | null | undefined,
  report: Report,
  removeActivity: (id: string) => void,
  onNavigate?: (path: string) => void
) {
  const workspacesService = useService(WorkspacesService);
  const profileCache = useService(WorkspaceProfileCacheStore);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const refresh = useRef<(() => Promise<void>) | null>(null);
  const [inventory, setInventory] =
    useState<gdriveNbstore.DriveWorkspaceStates | null>(null);

  useEffect(() => {
    setInventory(null);
    if (!api || !signedIn) return;
    let alive = true;
    // A delete prompt belongs only to the session that discovered it.
    const kept = new Set<string>();
    let pulling: Promise<void> | null = null;
    const email = accountEmail ?? null;
    const runPull = async () => {
      report('drive', {
        label: 'Google Drive',
        state: 'working',
        detail: 'Looking for workspaces…',
      });
      const drive = client(api);
      try {
        // 1) Flush pending workspace deletions (per-item try/catch so one failure
        //    never starves other deletions or remote workspace discovery).
        const pendingBefore = getPendingDeletedWorkspaces(email);
        for (const [delId, deletedAt] of Object.entries(pendingBefore)) {
          if (!alive) return;
          removeActivity(delId);
          try {
            if (gdriveNbstore.deleteDriveWorkspace) {
              await gdriveNbstore.deleteDriveWorkspace(drive, delId, deletedAt);
            }
            if (!alive) return;
            removePendingDeletedWorkspace(delId, email);
          } catch (error) {
            console.warn(
              'Google Drive: pending workspace delete failed',
              delId,
              error
            );
          }
        }

        // 1b) Flush pending offline document deletions for this account.
        const pendingDocs = getPendingDeletedDocs(email);
        for (const [wsId, docsMap] of Object.entries(pendingDocs)) {
          if (!alive) return;
          for (const [docId, deletedAt] of Object.entries(docsMap)) {
            if (!alive) return;
            try {
              let confirmed = true;
              if (gdriveNbstore.tombstoneDriveDoc) {
                const res = await gdriveNbstore.tombstoneDriveDoc(
                  drive,
                  wsId,
                  docId,
                  deletedAt
                );
                if (res === false) confirmed = false;
              }
              if (!alive) return;
              if (confirmed) removePendingDeletedDoc(wsId, docId, email);
            } catch (error) {
              console.warn(
                'Google Drive: pending doc delete failed',
                wsId,
                docId,
                error
              );
            }
          }
        }

        const states = gdriveNbstore.listDriveWorkspaceStates
          ? await gdriveNbstore.listDriveWorkspaceStates(drive)
          : {
              active: await gdriveNbstore.listDriveWorkspaces(drive),
              deletedIds: [] as string[],
            };
        if (!alive) return;

        const stillPending = getPendingDeletedWorkspaces(email);
        const deletedSet = new Set([
          ...states.deletedIds,
          ...Object.keys(stillPending),
        ]);
        const found = states.active.filter(ws => !deletedSet.has(ws.id));

        setInventory(states);
        report('drive', {
          label: 'Google Drive',
          state: 'done',
          detail: 'Up to date',
        });

        for (const delId of deletedSet) {
          removeActivity(delId);
        }

        const currentList = workspacesService.list.workspaces$.value;
        const have = new Set(currentList.map(w => w.id));
        let changedList = false;

        for (const delId of states.deletedIds) {
          if (!alive) return;
          try {
            // A pending delete of this workspace stays pending: the marker is
            // written before the files are removed, and only step 1 knows that
            // all of them are gone.
            setGDriveSyncEnabled(delId, false);
            if (!have.has(delId)) continue;
            markRemoteWorkspaceDeleted?.(delId);
            const meta = { id: delId, flavour: 'local' };
            const name =
              workspacesService.getProfile?.(meta)?.profile$?.value?.name;
            const title = `"${name || 'A workspace'}" was deleted on another device`;
            const remove = async () => {
              if (!alive) return;
              if (currentWorkspaceId() === delId) {
                const fallback = workspacesService.list.workspaces$.value.find(
                  w => w.id !== delId && !deletedSet.has(w.id)
                );
                const targetPath = fallback
                  ? `/workspace/${fallback.id}/all`
                  : '/';
                if (onNavigateRef.current) {
                  onNavigateRef.current(targetPath);
                } else {
                  window.history.replaceState(null, '', targetPath);
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }
              await workspacesService.deleteWorkspace?.(meta);
              workspacesService.list.revalidate?.();
            };
            // Only the desktop app moves it to an archive, elsewhere it is gone.
            if (!BUILD_CONFIG.isElectron && (await hasUnsentDocs(delId))) {
              if (!alive || kept.has(delId)) continue;
              kept.add(delId);
              notify.warning(
                {
                  title,
                  message:
                    'It stays on this device, because it has changes that never reached Google Drive.',
                  actions: [
                    {
                      key: 'delete',
                      label: 'Delete it here too',
                      onClick: () =>
                        void remove().catch(error => {
                          kept.delete(delId);
                          notify.error({
                            title: 'Failed to remove workspace',
                            message: describeError(error),
                          });
                        }),
                    },
                  ],
                },
                { duration: Infinity }
              );
              continue;
            }
            await remove();
            notify({ title });
            changedList = true;
          } catch (error) {
            console.warn(
              'Google Drive: failed to remove remotely deleted workspace',
              delId,
              error
            );
          }
        }

        for (const ws of found) {
          // Show the Drive name until the workspace's own docs arrive.
          const meta = { id: ws.id, flavour: 'local' };
          const profile = workspacesService.getProfile(meta);
          if (!profile?.profile$?.value?.name && ws.name) {
            profileCache.setProfileCache?.(meta, {
              ...profile?.profile$?.value,
              name: ws.name,
            });
          }
          if (have.has(ws.id)) continue;
          cancelPendingDeletedWorkspace(ws.id);
          addWorkspaceToAccount(ws.id, email);
          setGDriveSyncEnabled(ws.id, true);
          _addLocalWorkspace(ws.id);
          changedList = true;
        }
        if (changedList) {
          workspacesService.list.revalidate?.();
        }
      } catch (error) {
        // Offline or Drive unreachable: the next round tries again.
        if (alive)
          report('drive', {
            label: 'Google Drive',
            state: 'error',
            detail: describeError(error),
          });
      }
    };
    const pull = () => {
      pulling ??= runPull().finally(() => {
        pulling = null;
      });
      return pulling;
    };
    refresh.current = pull;
    pull().catch(() => {});
    const refreshVisible = () => {
      if (!document.hidden) pull().catch(() => {});
    };
    document.addEventListener('visibilitychange', refreshVisible);
    const timer = setInterval(refreshVisible, RELIST_EVERY_MS);
    // A workspace deleted here must be gone on the other devices even if the app
    // is closed right after it. A round that runs already may have missed it.
    const changes = new BroadcastChannel(
      LOCAL_WORKSPACE_CHANGED_BROADCAST_CHANNEL_KEY
    );
    changes.onmessage = () => {
      if (!Object.keys(getPendingDeletedWorkspaces(email)).length) return;
      Promise.resolve(pulling).then(refreshVisible, refreshVisible);
    };
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', refreshVisible);
      refresh.current = null;
      clearInterval(timer);
      changes.close();
    };
  }, [
    accountEmail,
    api,
    profileCache,
    signedIn,
    workspacesService,
    report,
    removeActivity,
  ]);
  return { inventory, refresh };
}

/** Signing out (or starting signed out) stops sync on this device in-place; local data stays. */
export function useStopSyncOnSignOut(
  state: string | undefined,
  locals: WorkspaceMetadata[],
  workspacesService: WorkspacesService
) {
  useEffect(() => {
    if (state !== 'signed-out') return;
    setGDriveAccountActive(false);
    for (const meta of locals) {
      if (!getGDriveSyncEnabled(meta.id)) continue;
      setGDriveSyncEnabled(meta.id, false);
      workspacesService.reconfigureWorkspace?.(meta).catch(console.error);
    }
  }, [locals, state, workspacesService]);
}
