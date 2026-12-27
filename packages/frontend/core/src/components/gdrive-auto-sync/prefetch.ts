import type {
  Workspace,
  WorkspacesService,
} from '@affine/core/modules/workspace';
import * as gdriveConfig from '@affine/core/modules/workspace-engine/impls/gdrive-config';
import type { DownloadProgress } from '@affine/nbstore';
import {
  combineLatest,
  filter,
  firstValueFrom,
  fromEvent,
  takeUntil,
} from 'rxjs';

export type Activity = {
  label: string;
  state: 'working' | 'done' | 'error' | 'waiting';
  detail: string;
};
export type Report = (id: string, activity: Activity) => void;

export function describeError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function megabytes(bytes: number) {
  if (bytes > 0 && bytes < 10000) return '<0.01 MB';
  return (bytes / 1000000).toFixed(2) + ' MB';
}

export function formatDownloadProgress(progress?: DownloadProgress) {
  if (!progress) return '';
  const left =
    progress.remaining === null
      ? 'Calculating remaining size…'
      : megabytes(progress.remaining) + ' left';
  return megabytes(progress.downloaded) + ' downloaded · ' + left;
}

export function watchWorkspace(
  workspace: Workspace,
  report: Report,
  onIncomplete?: (message: string) => void,
  onProgress?: () => void
) {
  const { doc, blob } = workspace.engine;
  let leastLeft = Infinity;
  let mostDownloaded = -1;
  const sub = combineLatest([doc.state$, blob.state$]).subscribe(
    ([docs, files]) => {
      const error =
        docs.syncErrorMessage ||
        (files.overCapacity
          ? 'Storage full'
          : files.error
            ? `${files.error} file transfers failed`
            : null);
      const busy =
        !docs.synced ||
        docs.updating ||
        files.uploading + files.downloading > 0;
      const left = docs.syncing + files.uploading + files.downloading;
      const downloaded = docs.downloadProgress?.downloaded ?? 0;
      // Retries go up and down, so only a new best counts.
      if (left < leastLeft || downloaded > mostDownloaded) {
        leastLeft = Math.min(leastLeft, left);
        mostDownloaded = Math.max(mostDownloaded, downloaded);
        onProgress?.();
      }
      if (
        docs.syncError?.name === 'DOC_INCOMPLETE' &&
        !docs.syncing &&
        docs.syncErrorMessage
      ) {
        onIncomplete?.(docs.syncErrorMessage);
      }
      report(workspace.id, {
        label: workspace.name$.value || workspace.id,
        state: error ? 'error' : busy ? 'working' : 'done',
        detail:
          error ||
          (busy
            ? [
                docs.syncing || files.downloading
                  ? formatDownloadProgress(docs.downloadProgress)
                  : '',
                docs.syncing ? `${docs.syncing} documents left` : '',
                files.uploading ? `${files.uploading} uploading` : '',
                files.downloading ? `${files.downloading} downloading` : '',
              ]
                .filter(Boolean)
                .join(' · ') || 'Checking changes…'
            : 'Up to date'),
      });
    }
  );
  return () => sub.unsubscribe();
}

/** Share the open editor's engine. Bound memory on Android by releasing
 * each background workspace before opening the next. */
export async function syncWorkspaces(
  service: WorkspacesService,
  currentId: string | null,
  signal: AbortSignal,
  report: Report,
  manual: boolean,
  onRemoteWorkspaceDeleted?: (workspaceId: string) => void
) {
  const pendingDeleted = gdriveConfig.getPendingDeletedWorkspaces?.() ?? {};
  const metas = service.list.workspaces$.value
    .filter(
      m =>
        m.flavour === 'local' &&
        !pendingDeleted[m.id] &&
        (manual || m.id !== currentId)
    )
    .sort((a, b) => Number(b.id === currentId) - Number(a.id === currentId));
  for (const metadata of metas) {
    signal.throwIfAborted();
    const { id } = metadata;
    if ((gdriveConfig.getPendingDeletedWorkspaces?.() ?? {})[id]) {
      continue;
    }
    const label = service.getProfile(metadata).name$.value || id;
    if (!gdriveConfig.getGDriveSyncEnabled(id)) {
      report(id, {
        label,
        state: 'waiting',
        detail: 'Waiting for Drive setup',
      });
      continue;
    }
    // Ends a sync that stands still, not one that takes long.
    const stalled = new AbortController();
    let allowedMs = 3 * 60_000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const restartLimit = () => {
      clearTimeout(timer);
      timer = setTimeout(() => stalled.abort(), allowedMs);
    };
    restartLimit();
    const limit = AbortSignal.any([signal, stalled.signal]);
    let release: (() => void) | undefined;
    let unwatch: (() => void) | undefined;
    try {
      const { workspace, dispose } = service.open({ metadata });
      release = dispose;
      const { doc, blob } = workspace.engine;
      // A device without the missing history cannot heal it alone. Let other
      // workspaces and attachments finish instead of waiting three minutes.
      const incomplete = new AbortController();
      unwatch = watchWorkspace(
        workspace,
        report,
        message => incomplete.abort(new Error(message)),
        restartLimit
      );
      if (manual) await doc.refreshWorkspaceState();
      try {
        await doc.waitForSynced(
          undefined,
          AbortSignal.any([limit, incomplete.signal])
        );
      } catch (error) {
        if (!incomplete.signal.aborted) throw error;
      }
      limit.throwIfAborted();
      // One large file shows no progress until it is done. Its requests have
      // their own limits.
      allowedMs = 30 * 60_000;
      restartLimit();
      // Join the worker's shared transfer before releasing a background
      // workspace. An idle event may otherwise precede the first download.
      await blob.fullDownload('gdrive', limit);
      limit.throwIfAborted();
      const files = await firstValueFrom(
        blob.state$.pipe(
          filter(f => !f.uploading && !f.downloading),
          takeUntil(fromEvent(limit, 'abort'))
        )
      );
      incomplete.signal.throwIfAborted();
      if (files.overCapacity || files.error)
        throw new Error(
          files.overCapacity
            ? 'Storage full'
            : `${files.error} file transfers failed`
        );
      report(id, {
        label: workspace.name$.value || label,
        state: 'done',
        detail: 'Up to date',
      });
    } catch (error) {
      const detail = limit.aborted
        ? 'Sync timed out. Local changes are saved.'
        : describeError(error);
      if (
        (error instanceof Error && error.name === 'SPACE_ACCESS_DENIED') ||
        detail.includes('deleted on Google Drive')
      ) {
        onRemoteWorkspaceDeleted?.(id);
      } else if (!signal.aborted) {
        report(id, {
          label,
          state: 'error',
          detail,
        });
      }
    } finally {
      clearTimeout(timer);
      unwatch?.();
      release?.();
    }
  }
}
