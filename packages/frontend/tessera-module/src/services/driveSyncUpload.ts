import {
  ATLAS_ACTION_SYNC_FILENAME,
  GOOGLE_DRIVE_FILES_API,
  GOOGLE_DRIVE_UPLOAD_API,
  buildDriveMultipartBody,
  createDriveAuthedFetch,
  invalidateAtlasDriveFolderCache,
} from '@atlas/shared';
import type { SyncDirectionStats, TesseraSnapshot } from '@tessera/core';
import { listActionFiles } from './driveSyncLocate.ts';
import { nameUpload, rememberUpload } from './driveSyncOverwritten.ts';
import {
  retryConflict,
  type DriveSyncProgressEvent,
  type DriveSyncResult,
} from './driveSyncTypes.ts';

/**
 * Upload step of syncWithGoogleDrive (driveSync.ts): verify the live
 * revision, then PATCH (If-Match) or create the Todos file. A concurrent
 * writer or a competing new file returns `retry_conflict`.
 */
export async function pushMergedSnapshot({
  authedFetch,
  merged,
  remoteSnapshot,
  existingFileId,
  remoteRevId,
  etag,
  useAppData,
  folderId,
  stats,
  onProgress,
}: {
  authedFetch: ReturnType<typeof createDriveAuthedFetch>;
  merged: TesseraSnapshot;
  remoteSnapshot: TesseraSnapshot | null;
  existingFileId: string | null;
  remoteRevId: string | null;
  etag: string | null;
  useAppData: boolean;
  folderId: string | null;
  stats: SyncDirectionStats;
  onProgress?: (ev: DriveSyncProgressEvent) => void;
}): Promise<DriveSyncResult> {
  // Verify live headRevisionId immediately before PATCH to guard against concurrent Android/Desktop uploads
  if (existingFileId) {
    const checkRes = await authedFetch(
      `${GOOGLE_DRIVE_FILES_API}/${existingFileId}?fields=id,headRevisionId,modifiedTime,trashed`
    );
    if (checkRes.status === 404) {
      return retryConflict(merged, remoteSnapshot, stats);
    }
    if (!checkRes.ok)
      throw new Error(`Drive revision check failed (${checkRes.status})`);
    const liveMeta = (await checkRes.json()) as {
      headRevisionId?: string;
      modifiedTime?: string;
      trashed?: boolean;
    };
    if (liveMeta.trashed) {
      return retryConflict(merged, remoteSnapshot, stats);
    }
    const liveRev = liveMeta.headRevisionId ?? liveMeta.modifiedTime ?? null;
    if (!liveRev)
      throw new Error('Drive revision check returned no revision identifier');
    if (remoteRevId && liveRev !== remoteRevId) {
      return {
        status: 'retry_conflict',
        merged,
        remoteSnapshot,
        remoteFileId: existingFileId,
        remoteRevId: liveRev,
        conflicts: [],
        stats,
        uploaded: false,
      };
    }
  }

  onProgress?.({
    level: 'item',
    phase: 'Uploading Action snapshot',
    currentItem: `${merged.items.filter(i => !i.deletedAt).length} tasks · ${merged.sessions.length} sessions`,
    message: `↑ Uploading Action snapshot (${merged.items.filter(i => !i.deletedAt).length} tasks, ${merged.sessions.length} focus sessions)`,
  });

  const metadata = existingFileId
    ? { name: ATLAS_ACTION_SYNC_FILENAME }
    : useAppData || !folderId
      ? { name: ATLAS_ACTION_SYNC_FILENAME, parents: ['appDataFolder'] }
      : { name: ATLAS_ACTION_SYNC_FILENAME, parents: [folderId] };
  const uploads = nameUpload(remoteSnapshot);
  const { contentTypeHeader, body } = buildDriveMultipartBody(
    metadata,
    JSON.stringify({ ...merged, uploads }),
    {
      boundaryPrefix: 'tessera',
    }
  );

  const uploadUrl = existingFileId
    ? `${GOOGLE_DRIVE_UPLOAD_API}/${existingFileId}?uploadType=multipart&fields=id,headRevisionId,modifiedTime`
    : `${GOOGLE_DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,headRevisionId,modifiedTime`;

  const headers: Record<string, string> = {
    'Content-Type': contentTypeHeader,
  };
  if (existingFileId && etag) {
    headers['If-Match'] = etag;
  }

  const upRes = await authedFetch(uploadUrl, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers,
    body,
  });
  if (upRes.status === 412 || upRes.status === 409 || upRes.status === 404) {
    if (upRes.status === 404) {
      invalidateAtlasDriveFolderCache();
    }
    return {
      status: 'retry_conflict',
      merged,
      remoteSnapshot,
      remoteFileId: existingFileId,
      remoteRevId,
      conflicts: [],
      stats,
      uploaded: false,
    };
  }
  if (!upRes.ok) {
    // Google's own sentence, such as the one about a full Drive.
    const reason = (await upRes.json().catch(() => null))?.error?.message;
    throw new Error(
      `Drive upload failed (${upRes.status})${reason ? `: ${reason}` : ''}`
    );
  }

  const upMeta = (await upRes.json()) as {
    id?: string;
    headRevisionId?: string;
    modifiedTime?: string;
  };
  if (!existingFileId) {
    if (!upMeta.id)
      throw new Error('Drive did not identify the created Todos file');
    const check = await listActionFiles(authedFetch, folderId);
    if (check.status !== 200)
      throw new Error(`Drive list failed (${check.status})`);
    // Keep the local edits pending. The retry will merge them into the
    // shared file. Never delete a competing file containing another writer's data.
    if (check.files[0] && check.files[0].id !== upMeta.id)
      return retryConflict(merged, remoteSnapshot, stats);
  }
  rememberUpload(existingFileId, uploads, remoteSnapshot);
  return {
    status: 'synced',
    merged,
    remoteSnapshot: merged,
    remoteFileId: upMeta.id ?? existingFileId,
    remoteRevId: upMeta.headRevisionId ?? upMeta.modifiedTime ?? remoteRevId,
    conflicts: [],
    stats,
    uploaded: true,
  };
}
