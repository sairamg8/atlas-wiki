import {
  ATLAS_ACTION_BLOB_PREFIX,
  GOOGLE_DRIVE_FILES_API,
  GOOGLE_DRIVE_UPLOAD_API,
  escapeDriveQueryValue,
  buildDriveMultipartBody,
  errorText,
  type DriveFetch,
} from '@atlas/shared';
import type { TesseraSnapshot } from '@tessera/core';
import { idbGetBlob, idbSaveBlob, idbBlobKeys } from './idbStore.ts';
import type { DriveSyncProgressEvent } from './driveSyncTypes.ts';

const FIRST_RETRY_MS = 60_000;
const MAX_RETRY_MS = 30 * 60_000;

/** What attachments still need. Kept while the app runs. */
const work = {
  /** Every attachment was compared with Drive since the app started. */
  compared: false,
  /** An attachment was uploaded and the todo file not written since. */
  unannounced: false,
  /**
   * Failed transfers. Each waits 1, 2, 4 … 30 minutes for its next try, so it
   * neither holds up the todos nor sends the same large file all the time.
   */
  failed: new Map<
    string,
    { message: string; delay: number; retryAt: number }
  >(),
};

/** Content hash and file name of every attachment of an existing todo. */
function attachmentNames(snapshot: TesseraSnapshot) {
  const names = new Map<string, string>();
  for (const item of snapshot.items) {
    if (item.deletedAt) continue;
    for (const att of item.attachments ?? []) {
      if (att.blobHash && typeof att.blobHash === 'string') {
        names.set(att.blobHash, att.name);
      }
    }
  }
  return names;
}

/** Whether attachments need a sync although the todo file did not change. */
export function attachmentsDue(snapshot: TesseraSnapshot) {
  if (!work.compared || work.unannounced)
    return attachmentNames(snapshot).size > 0;
  return [...work.failed.values()].some(f => f.retryAt <= Date.now());
}

/** Why an attachment is not transferred yet: file name and real error. */
export function attachmentError() {
  return work.failed.values().next().value?.message ?? null;
}

/**
 * Other devices look for attachments only when the todo file changes. True
 * when it must be written again because an attachment came after it.
 */
export function hasUnannouncedUpload() {
  return work.unannounced;
}

export function uploadsAnnounced() {
  work.unannounced = false;
}

/**
 * Uploads/downloads content-addressed Action attachment blobs referenced by
 * the snapshot. A failed transfer does not throw, see attachmentError().
 */
export async function syncActionBlobs(
  authedFetch: DriveFetch,
  snapshot: TesseraSnapshot,
  useAppData: boolean,
  folderId: string | null,
  onProgress?: (ev: DriveSyncProgressEvent) => void,
  retryFailedNow = false
): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const names = attachmentNames(snapshot);
  for (const hash of work.failed.keys()) {
    if (!names.has(hash)) work.failed.delete(hash);
  }
  const hashes = [...names.keys()].filter(
    hash =>
      retryFailedNow || (work.failed.get(hash)?.retryAt ?? 0) <= Date.now()
  );
  if (hashes.length === 0) return;

  // One paginated listing and a key-only IDB read avoid a network round
  // trip and a large base64 read for every already-synced attachment.
  const parent = useAppData || !folderId ? 'appDataFolder' : folderId;
  const query = `name contains '${ATLAS_ACTION_BLOB_PREFIX}' and '${escapeDriveQueryValue(parent)}' in parents and trashed=false`;
  const list = async () => {
    const files = new Map<string, string>();
    const params = new URLSearchParams({
      spaces: useAppData ? 'appDataFolder' : 'drive',
      q: query,
      orderBy: 'createdTime',
      fields: 'nextPageToken,files(id,name,createdTime)',
      pageSize: '1000',
    });
    for (;;) {
      const res = await authedFetch(`${GOOGLE_DRIVE_FILES_API}?${params}`);
      if (!res.ok)
        throw new Error(`Drive attachment listing failed (${res.status})`);
      const page = (await res.json()) as {
        nextPageToken?: string;
        files?: { id: string; name: string; createdTime?: string }[];
      };
      // Keep the oldest file id on duplicate blob filenames so all devices converge.
      for (const file of page.files ?? []) {
        if (!files.has(file.name)) files.set(file.name, file.id);
      }
      if (!page.nextPageToken) return files;
      params.set('pageToken', page.nextPageToken);
    }
  };
  const [remote, local] = await Promise.all([list(), idbBlobKeys()]);
  let next = 0;
  let processed = 0;
  async function transfer(hash: string) {
    const shortHash = hash.slice(0, 8);
    const fileName = `${ATLAS_ACTION_BLOB_PREFIX}${hash}.json`;
    const existingBlobId = remote.get(fileName);
    if (local.has(hash) && existingBlobId) return;
    if (!existingBlobId) {
      const localDataUrl = await idbGetBlob(hash);
      if (!localDataUrl) {
        onProgress?.({
          level: 'warn',
          phase: 'Syncing Action attachments',
          message: `Attachment ${shortHash} is unavailable on both devices`,
        });
        return;
      }
      const metadata = { name: fileName, parents: [parent] };
      const { contentTypeHeader, body } = buildDriveMultipartBody(
        metadata,
        JSON.stringify({ hash, dataUrl: localDataUrl }),
        { boundaryPrefix: 'tessera_blob' }
      );
      const upBlobRes = await authedFetch(
        `${GOOGLE_DRIVE_UPLOAD_API}?uploadType=multipart&fields=id`,
        {
          method: 'POST',
          headers: { 'Content-Type': contentTypeHeader },
          body,
        }
      );
      if (!upBlobRes.ok)
        throw new Error(`Drive attachment upload failed (${upBlobRes.status})`);
      work.unannounced = true;
    } else {
      let res = await authedFetch(
        `${GOOGLE_DRIVE_FILES_API}/${existingBlobId}?alt=media`
      );
      if (!res.ok && res.status !== 404) {
        // Retry once for transient download failures before falling back to warning.
        res = await authedFetch(
          `${GOOGLE_DRIVE_FILES_API}/${existingBlobId}?alt=media`
        );
      }
      if (res.status === 404) {
        onProgress?.({
          level: 'warn',
          phase: 'Syncing Action attachments',
          message: `Attachment ${shortHash} was deleted or missing on Drive`,
        });
        return;
      }
      if (!res.ok)
        throw new Error(`Drive attachment download failed (${res.status})`);
      const data = (await res.json()) as { hash?: string; dataUrl?: string };
      if (
        data.hash !== hash ||
        typeof data.dataUrl !== 'string' ||
        !(await idbSaveBlob(hash, data.dataUrl))
      ) {
        throw new Error(`Could not save attachment ${shortHash}`);
      }
    }
    onProgress?.({
      level: 'item',
      phase: 'Syncing Action attachments',
      currentItem: `Blob ${shortHash}`,
      message: `${existingBlobId ? 'Downloaded' : 'Uploaded'} Action attachment ${shortHash}`,
    });
  }
  // Limit concurrent base64 payloads on phones. Finish in-flight requests
  // before going on so a retry cannot race a previous upload. After a failure
  // start no other: without a network each one would hold up the todos.
  let stopped = false;
  async function worker() {
    while (!stopped && next < hashes.length) {
      const hash = hashes[next++]!;
      try {
        await transfer(hash);
        work.failed.delete(hash);
        onProgress?.({
          phase: 'Syncing Action attachments',
          processed: ++processed,
          total: hashes.length,
        });
      } catch (error) {
        stopped = true;
        const delay = Math.min(
          MAX_RETRY_MS,
          (work.failed.get(hash)?.delay ?? FIRST_RETRY_MS / 2) * 2
        );
        const message = `${names.get(hash) ?? 'Attachment'}: ${errorText(error, 'Transfer failed')}`;
        work.failed.set(hash, { message, delay, retryAt: Date.now() + delay });
        onProgress?.({
          level: 'error',
          phase: 'Syncing Action attachments',
          message: 'Attachment transfer failed',
          detail: message,
        });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, hashes.length) }, worker));
  work.compared = next >= hashes.length;
}
