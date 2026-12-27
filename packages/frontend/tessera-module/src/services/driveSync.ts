import {
  ATLAS_ACTION_SYNC_FILENAME,
  GOOGLE_DRIVE_FILES_API,
  createDriveAuthedFetch,
} from '@atlas/shared';
import { isSnapshotEquivalent } from '@tessera/core';
import type {
  ConflictPolicy,
  PersistedSyncState,
  SyncDirectionStats,
  TesseraSnapshot,
} from '@tessera/core';
import {
  attachmentError,
  attachmentsDue,
  hasUnannouncedUpload,
  syncActionBlobs,
  uploadsAnnounced,
} from './driveSyncBlobs.ts';
import { locateRemoteSyncFile } from './driveSyncLocate.ts';
import { selectMergeResult } from './driveSyncMerge.ts';
import {
  downloadRemoteSnapshot,
  matchesCheckpoint,
  syncStateForMerge,
} from './driveSyncSnapshot.ts';
import { pushMergedSnapshot } from './driveSyncUpload.ts';
import {
  retryConflict,
  type DriveSyncProgressEvent,
  type DriveSyncResult,
} from './driveSyncTypes.ts';

export type {
  DriveSyncProgressEvent,
  DriveSyncResult,
} from './driveSyncTypes.ts';

/**
 * Optimistic-concurrency 3-way Drive sync inside `"Atlas Wiki Sync"` (`drive.file` primary with `appDataFolder` fallback):
 * - Checks `headRevisionId` & `ETag` (`If-Match`) to prevent concurrent multi-device overwrites.
 * - Uses `isSnapshotEquivalent` to skip redundant PATCH uploads on clean pulls.
 * - Never pushes conflicted items over remote when `conflicts.length > 0`.
 * - Retries once on 401 when `refreshToken` callback is supplied.
 * - Syncs large content-addressed Action attachment blobs (`atlas-action-blob-<hash>.json`) into IndexedDB.
 */
export async function syncWithGoogleDrive(params: {
  local: TesseraSnapshot;
  syncState: PersistedSyncState;
  accessToken: string | null;
  refreshToken?: () => Promise<string | null>;
  policy?: ConflictPolicy;
  uploadIfClean?: boolean;
  metadataOnlyCheck?: boolean;
  verifyLocation?: boolean;
  /** Try failed attachments now instead of after their wait. */
  retryAttachments?: boolean;
  onProgress?: (ev: DriveSyncProgressEvent) => void;
}): Promise<DriveSyncResult> {
  const {
    local,
    syncState,
    policy = 'auto',
    refreshToken,
    onProgress,
  } = params;
  const zeroStats: SyncDirectionStats = {
    cloudToLocal: 0,
    localToCloud: 0,
    autoResolved: 0,
  };
  const token = params.accessToken;

  if (!token) {
    return {
      status: 'local_preview',
      merged: { ...local, updatedAt: Date.now() },
      remoteSnapshot: null,
      remoteFileId: syncState.lastSyncedFileId,
      remoteRevId: syncState.lastSyncedRevId,
      conflicts: [],
      stats: zeroStats,
      uploaded: false,
    };
  }

  const authedFetch = createDriveAuthedFetch(token, refreshToken);
  // Startup and foreground checks usually need only the last known revision.
  // A missing, renamed or trashed file falls back to normal folder discovery.
  const { lastSyncedFileId: knownId, lastSyncedRevId: knownRev } = syncState;
  let located: Awaited<ReturnType<typeof locateRemoteSyncFile>> | undefined;
  const unchanged = (rev: string | undefined): DriveSyncResult | null => {
    if (
      !params.metadataOnlyCheck ||
      !knownId ||
      !knownRev ||
      rev !== knownRev ||
      !syncState.baseSnapshot ||
      syncState.localSeq !== syncState.lastSyncedSeq ||
      !matchesCheckpoint(local, syncState.baseSnapshot) ||
      attachmentsDue(local)
    )
      return null;
    return {
      status: 'synced',
      merged: local,
      remoteSnapshot: null,
      remoteFileId: knownId,
      remoteRevId: knownRev,
      conflicts: [],
      stats: zeroStats,
      uploaded: false,
      attachmentError: attachmentError(),
    };
  };
  if (
    params.metadataOnlyCheck &&
    !params.verifyLocation &&
    knownId &&
    knownRev &&
    syncState.baseSnapshot
  ) {
    const response = await authedFetch(
      `${GOOGLE_DRIVE_FILES_API}/${encodeURIComponent(knownId)}?fields=id,name,headRevisionId,modifiedTime,trashed,parents,spaces`
    );
    if (response.ok) {
      const meta = (await response.json()) as {
        name?: string;
        headRevisionId?: string;
        modifiedTime?: string;
        trashed?: boolean;
        parents?: string[];
        spaces?: string[];
      };
      if (!meta.trashed && meta.name === ATLAS_ACTION_SYNC_FILENAME) {
        const hit = unchanged(meta.headRevisionId ?? meta.modifiedTime);
        if (hit) return hit;
        // Reuse the verified Drive file and folder on edits. Still merge
        // against the live bytes and recheck the revision before PATCH.
        const useAppData = Boolean(meta.spaces?.includes('appDataFolder'));
        const folderId = useAppData ? null : (meta.parents?.[0] ?? null);
        if (
          (useAppData || folderId) &&
          (meta.headRevisionId || meta.modifiedTime)
        ) {
          located = {
            useAppData,
            folderId,
            listData: { files: [{ ...meta, id: knownId }] },
          };
        }
      }
    } else if (response.status !== 404 && response.status !== 403) {
      throw new Error(`Drive metadata read failed (${response.status})`);
    }
  }

  onProgress?.({
    level: 'info',
    phase: 'Locating Drive folder',
    currentItem: ATLAS_ACTION_SYNC_FILENAME,
    message: `Checking remote Action file (${ATLAS_ACTION_SYNC_FILENAME})`,
  });

  const { useAppData, folderId, listData } =
    located ?? (await locateRemoteSyncFile(authedFetch));

  const fileMeta = listData.files?.[0];
  const existingFileId = fileMeta?.id ?? null;
  let remoteRevId = fileMeta?.headRevisionId ?? fileMeta?.modifiedTime ?? null;
  let etag: string | null = null;
  let remoteSnapshot: TesseraSnapshot | null = null;
  let aheadMs = 0;

  if (!located && existingFileId && existingFileId === knownId) {
    const hit = unchanged(remoteRevId ?? undefined);
    if (hit) return hit;
  }
  if (existingFileId && !located) {
    const metaRes = await authedFetch(
      `${GOOGLE_DRIVE_FILES_API}/${existingFileId}?fields=id,headRevisionId,modifiedTime,trashed`
    );
    if (metaRes.status === 404) {
      return retryConflict(local, null, zeroStats);
    }
    if (!metaRes.ok)
      throw new Error(`Drive metadata read failed (${metaRes.status})`);
    const m = (await metaRes.json()) as {
      headRevisionId?: string;
      modifiedTime?: string;
      trashed?: boolean;
    };
    if (m.trashed) {
      return retryConflict(local, null, zeroStats);
    }
    remoteRevId = m.headRevisionId ?? m.modifiedTime ?? remoteRevId;
  }

  if (existingFileId) {
    const download = await downloadRemoteSnapshot(
      authedFetch,
      existingFileId,
      onProgress
    );
    if (!download) return retryConflict(local, null, zeroStats);
    ({ etag, remoteSnapshot, aheadMs } = download);
  }

  const mergeState = syncStateForMerge(
    syncState,
    local,
    remoteSnapshot,
    knownId,
    existingFileId
  );
  const { merged, conflicts, stats } = selectMergeResult(
    local,
    remoteSnapshot,
    mergeState,
    policy,
    aheadMs
  );

  // Never push over remote if user-prompted unresolved conflicts exist
  if (conflicts.length > 0) {
    return {
      status: 'conflicts',
      merged,
      remoteSnapshot,
      remoteFileId: existingFileId,
      remoteRevId,
      conflicts,
      stats,
      uploaded: false,
    };
  }

  // Respect uploadIfClean=false on fresh cloud when local has zero edits relative to synced seq
  if (
    !existingFileId &&
    params.uploadIfClean === false &&
    syncState.localSeq === syncState.lastSyncedSeq
  ) {
    return {
      status: 'synced',
      merged,
      remoteSnapshot: null,
      remoteFileId: null,
      remoteRevId: null,
      conflicts: [],
      stats,
      uploaded: false,
    };
  }

  await syncActionBlobs(
    authedFetch,
    merged,
    useAppData,
    folderId,
    onProgress,
    params.retryAttachments
  );

  // Skip upload if Drive already holds an equivalent snapshot (clean Cloud -> Local pull or idle check)
  if (
    existingFileId &&
    remoteSnapshot &&
    isSnapshotEquivalent(remoteSnapshot, merged) &&
    !hasUnannouncedUpload()
  ) {
    return {
      status: 'synced',
      merged,
      remoteSnapshot,
      remoteFileId: existingFileId,
      remoteRevId,
      conflicts: [],
      stats,
      uploaded: false,
      attachmentError: attachmentError(),
    };
  }

  const pushed = await pushMergedSnapshot({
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
  });
  if (pushed.status === 'synced') uploadsAnnounced();
  return { ...pushed, attachmentError: attachmentError() };
}
