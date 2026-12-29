import {
  useGDriveAccountApi,
  useGDriveAccountStatus,
} from '@affine/core/desktop/dialogs/setting/workspace-setting/storage/use-gdrive-account';
import { WorkspacesService } from '@affine/core/modules/workspace';
import {
  isWorkspaceOfAccount,
  openGDriveAccount,
} from '@affine/core/modules/workspace-engine/impls/gdrive-accounts';
import { getLocalWorkspaceIds } from '@affine/core/modules/workspace-engine/impls/local';
import { syncTodosAndFiles } from '@tessera/module/hooks/driveSyncTransfer';
import { useTodosContext } from '@tessera/module/hooks/useTodosSync';
import { useLiveData, useService } from '@toeverything/infra';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { DriveActivity, useActivity } from './activity';
import {
  currentWorkspaceId,
  getPendingDeletedWorkspaces,
  setGDriveAccountActive,
} from './config';
import { useSendLastChanges } from './last-changes';
import { describeError, type Report, syncWorkspaces } from './prefetch';
import {
  usePullDriveWorkspaces,
  useStopSyncOnSignOut,
} from './pull-workspaces';
import { SyncWorkspaceMetadataGuard } from './workspace-metadata';

/**
 * Atlas: Google Drive sync belongs to the account, not to each workspace.
 * While signed in, every local workspace of that account syncs and every
 * workspace already in the user's Drive (synced by another device) is added
 * here, so there is no per-workspace switch and nothing to import by hand.
 * Signing out turns sync off again for this device; another account gets its
 * own workspaces (gdrive-accounts.ts). Mounted once at the app root.
 */
export const GDriveAutoSync = ({
  children,
  onNavigate,
}: {
  children: ReactNode;
  onNavigate?: (path: string) => void;
}) => {
  const api = useGDriveAccountApi();
  const status = useGDriveAccountStatus(api);
  const signedIn = status?.state === 'signed-in';
  const workspacesService = useService(WorkspacesService);
  const list = useLiveData(workspacesService.list.workspaces$);
  // Not only what `list` has: it still shows the last account when another one signs in.
  const locals = useMemo(
    () =>
      list.filter(
        w => w.flavour === 'local' && isWorkspaceOfAccount(w.id, status?.email)
      ),
    [list, status?.email]
  );

  const { rows, events, report, clear, remove } = useActivity();
  const {
    driveMeta,
    isOnline,
    storageHydrated,
    oauthStatusReady,
    pendingSync,
    syncing,
    syncError,
    lastSyncError,
    runDriveSync,
  } = useTodosContext();
  const ready =
    signedIn && storageHydrated && oauthStatusReady && driveMeta.connected;
  const { refresh, inventory } = usePullDriveWorkspaces(
    api,
    signedIn,
    status?.email,
    report,
    remove,
    onNavigate
  );
  const [running, setRunning] = useState(false);
  const job = useRef<Promise<void> | null>(null);
  const controller = useRef<AbortController | null>(null);
  const startupSynced = useRef(false);
  useStopSyncOnSignOut(status?.state, locals, workspacesService);
  useSendLastChanges(api, signedIn, isOnline, workspacesService, () =>
    syncTodosAndFiles(() =>
      runDriveSync({ silent: true, metadataOnlyCheck: true })
    )
  );

  useEffect(() => {
    if (status?.state === 'signed-in') {
      if (openGDriveAccount(status.email, getLocalWorkspaceIds()))
        workspacesService.list.revalidate?.();
    } else if (status?.state === 'signed-out') {
      setGDriveAccountActive(false);
    }
  }, [status?.email, status?.state, workspacesService]);

  // Immediately push pending local workspace deletions whenever the local list shrinks.
  const prevLocalIdsRef = useRef<string[]>([]);
  useEffect(() => {
    const nextIds = locals.map(w => w.id);
    const removed = prevLocalIdsRef.current.filter(id => !nextIds.includes(id));
    prevLocalIdsRef.current = nextIds;
    for (const id of removed) {
      remove(id);
    }
    if (
      removed.length > 0 &&
      signedIn &&
      isOnline &&
      Object.keys(getPendingDeletedWorkspaces(status?.email)).length > 0
    ) {
      refresh.current?.().catch(console.error);
    }
  }, [isOnline, locals, refresh, remove, signedIn, status?.email]);

  useEffect(() => {
    startupSynced.current = false;
    if (!signedIn) {
      clear();
    }
    return () => {
      controller.current?.abort();
      job.current = null;
      setRunning(false);
    };
  }, [clear, signedIn, status?.email]);

  useEffect(() => {
    if (!signedIn) return;
    const error = syncError && (lastSyncError || 'Could not sync tasks');
    report('todos', {
      label: 'Todos',
      state: error
        ? 'error'
        : syncing
          ? 'working'
          : !ready || pendingSync || !driveMeta.lastSyncedAt
            ? 'waiting'
            : 'done',
      detail:
        error ||
        (syncing
          ? 'Transferring tasks and attachments…'
          : !ready
            ? 'Connecting…'
            : pendingSync
              ? 'Changes pending'
              : driveMeta.lastSummary || 'Checking for changes…'),
    });
  }, [
    signedIn,
    ready,
    driveMeta.lastSyncedAt,
    driveMeta.lastSummary,
    syncError,
    lastSyncError,
    syncing,
    pendingSync,
    report,
  ]);

  const onRemoteWorkspaceDeleted = useCallback(
    (workspaceId: string) => {
      remove(workspaceId);
      refresh.current?.().catch(console.error);
    },
    [refresh, remove]
  );

  const syncAll = useCallback(
    (manual = true) => {
      if (job.current) return job.current;
      if (!signedIn || !isOnline) return Promise.resolve();
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const activeReport: Report = (id, row) => {
        if (!abort.signal.aborted) report(id, row);
      };
      setRunning(true);
      const syncTasks = async () => {
        // useTodosSync owns the initial and reconnect pulls, including dirty edits.
        if (!manual) return;
        const result = await runDriveSync({
          silent: true,
          uploadIfClean: true,
        });
        if (!result.ok || result.status !== 'synced') {
          activeReport('todos', {
            label: 'Todos',
            state: 'error',
            detail: result.message || 'Sync failed',
          });
        }
      };
      job.current = Promise.all([
        syncTasks().catch(error =>
          activeReport('todos', {
            label: 'Todos',
            state: 'error',
            detail: describeError(error),
          })
        ),
        (async () => {
          await refresh.current?.();
          await workspacesService.list.waitForRevalidation(abort.signal);
          await syncWorkspaces(
            workspacesService,
            currentWorkspaceId(),
            abort.signal,
            activeReport,
            manual,
            onRemoteWorkspaceDeleted
          );
        })().catch(error =>
          activeReport('drive', {
            label: 'Google Drive',
            state: 'error',
            detail: describeError(error),
          })
        ),
      ])
        .then(() => {})
        .finally(() => {
          if (controller.current === abort) {
            job.current = null;
            setRunning(false);
          }
        });
      return job.current;
    },
    [
      signedIn,
      isOnline,
      runDriveSync,
      refresh,
      report,
      workspacesService,
      onRemoteWorkspaceDeleted,
    ]
  );

  // Workspace discovery and downloads can run before Todos finishes hydrating.
  useEffect(() => {
    if (!signedIn || !isOnline) {
      startupSynced.current = false;
      return;
    }
    if (startupSynced.current) return;
    startupSynced.current = true;
    syncAll(false).catch(console.error);
  }, [signedIn, isOnline, syncAll]);

  const activity = useMemo(
    () => ({
      rows,
      events,
      report,
      remove,
      onRemoteWorkspaceDeleted,
      running,
      online: isOnline,
      syncAll: ready && isOnline ? () => syncAll() : undefined,
    }),
    [
      rows,
      events,
      report,
      remove,
      onRemoteWorkspaceDeleted,
      running,
      isOnline,
      ready,
      syncAll,
    ]
  );
  return (
    <DriveActivity.Provider value={activity}>
      {api &&
        signedIn &&
        locals.map(meta => (
          <SyncWorkspaceMetadataGuard
            key={meta.id}
            api={api}
            meta={meta}
            inventory={inventory}
          />
        ))}
      {children}
    </DriveActivity.Provider>
  );
};
