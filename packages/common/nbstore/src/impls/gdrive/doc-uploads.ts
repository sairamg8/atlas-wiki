import type { DocClock, DocRecord, DocUpdate } from '../../storage';
import { type DriveDocContext, MERGED_UPDATE_GRACE_MS } from './doc-context';
import { cacheKey, entryModifiedMs } from './doc-file-cache';
import type { DocFileEntry } from './space';
import { asDocError, sameDocState } from './util';

/** Upload one local Yjs update as a new `.yupdate` file. */
export async function uploadDocUpdate(
  ctx: DriveDocContext,
  update: DocUpdate
): Promise<DocClock> {
  const space = ctx.space;
  if (space.isDocDeleted(update.docId)) {
    throw Object.assign(new Error('Document was deleted'), {
      name: 'DOC_DELETED',
    });
  }
  const ts = ctx.nextTs(update.docId);
  const appProperties = {
    doc: update.docId,
    ts: String(ts),
    dev: space.deviceId,
  };
  let file;
  try {
    file = await space.client.upload(
      {
        name: `${ts}-${space.deviceId}.yupdate`,
        parentId: space.getFolders().updates,
        appProperties,
      },
      update.bin
    );
  } catch (error) {
    return space.rethrowIfWorkspaceDeleted(error).catch(reason => {
      throw asDocError(reason, 'DOC_UPLOAD_FAILED');
    });
  }
  const entry = {
    id: file.id,
    docId: update.docId,
    ts,
    dev: space.deviceId,
    modifiedMs: Date.parse(file.modifiedTime ?? '') || Date.now(),
  };
  space.updates.set(file.id, entry);
  ctx.files.set(cacheKey(entry), update.bin);
  ctx.connection.markWriteSucceeded();
  return { docId: update.docId, timestamp: new Date(entry.modifiedMs) };
}

/**
 * Write this device's `.ysnapshot` of a doc. Same state as on Drive: only the
 * timestamp moves forward, no re-upload. Returns whether content was written.
 */
export async function writeDeviceSnapshot(
  ctx: DriveDocContext,
  snapshot: DocRecord
): Promise<boolean> {
  const space = ctx.space;
  if (space.isDocDeleted(snapshot.docId)) return false;
  const own = space
    .entriesForDoc(space.snapshots, snapshot.docId)
    .find(e => e.dev === space.deviceId);
  const ts = Math.max(snapshot.timestamp.getTime(), own?.ts ?? 0);
  const appProperties = {
    doc: snapshot.docId,
    ts: String(ts),
    dev: space.deviceId,
  };
  if (own) {
    const current = await ctx.read(own);
    if (current && sameDocState(current, snapshot.bin)) {
      if (ts > own.ts) {
        try {
          const file = await space.client.updateMetadata(own.id, {
            appProperties,
          });
          const entry = {
            ...own,
            ts,
            modifiedMs: Date.parse(file.modifiedTime ?? '') || own.modifiedMs,
          };
          space.snapshots.set(own.id, entry);
          ctx.files.set(cacheKey(entry), current);
        } catch (error) {
          return space.rethrowIfWorkspaceDeleted(error);
        }
      }
      return false;
    }
  }
  let file;
  try {
    file = own
      ? await space.client.updateContent(own.id, snapshot.bin, appProperties)
      : await space.client.upload(
          {
            name: `${space.deviceId}.ysnapshot`,
            parentId: space.getFolders().snapshots,
            appProperties,
          },
          snapshot.bin
        );
  } catch (error) {
    return space.rethrowIfWorkspaceDeleted(error);
  }
  const entry = {
    id: file.id,
    docId: snapshot.docId,
    ts,
    dev: space.deviceId,
    modifiedMs: Date.parse(file.modifiedTime ?? '') || Date.now(),
  };
  space.snapshots.set(file.id, entry);
  ctx.files.set(cacheKey(entry), snapshot.bin);
  return true;
}

/** Delete merged update files older than the grace period. */
export async function deleteMergedUpdates(
  ctx: DriveDocContext,
  updates: DocRecord[],
  fileOf: (record: DocRecord) => DocFileEntry | undefined
): Promise<number> {
  const space = ctx.space;
  const cutoff = Date.now() - MERGED_UPDATE_GRACE_MS;
  let count = 0;
  for (const record of updates) {
    const entry = fileOf(record);
    if (!entry || entryModifiedMs(entry) > cutoff) continue;
    await space.client.delete(entry.id);
    space.updates.delete(entry.id);
    ctx.files.delete(cacheKey(entry));
    count++;
  }
  return count;
}
