import { GDRIVE_FOLDER_MIME, GDRIVE_ROOT_FOLDER_NAME } from './api';
import { type DriveClient, type DriveFile, driveQuote } from './drive-client';
import { ensureDriveFolder } from './folders';
import type {
  BlobFileEntry,
  DocFileEntry,
  SpaceChange,
  SpaceFolders,
} from './space-entries';
import { blobAddedAt, toDocEntry } from './space-entries';
import {
  isWorkspaceFolderDeleted,
  WorkspaceDeletedOnDriveError,
} from './workspaces';

/** Listing steps of GDriveSpace (space.ts), as functions over its state. */

/**
 * Find or create the folder tree. Duplicate copies (made by two callers at
 * once) are merged into the oldest; see folders.ts. Refuses to create or
 * reopen folders when the workspace carries a deletion tombstone
 * (`markDeleted` runs before WorkspaceDeletedOnDriveError is thrown).
 */
export async function resolveSpaceFolders(
  client: DriveClient,
  workspaceId: string,
  markDeleted: () => void
): Promise<SpaceFolders> {
  const c = client;
  const root = await ensureDriveFolder(c, GDRIVE_ROOT_FOLDER_NAME, null);
  const existingWs = await c.list(
    `name = ${driveQuote(workspaceId)} and mimeType = '${GDRIVE_FOLDER_MIME}' and ${driveQuote(root)} in parents and trashed = false`
  );
  if (existingWs.some(isWorkspaceFolderDeleted)) {
    markDeleted();
    throw new WorkspaceDeletedOnDriveError(workspaceId);
  }
  const workspace =
    existingWs.length === 1 &&
    existingWs[0].appProperties?.atlasWorkspace === workspaceId
      ? existingWs[0].id
      : await ensureDriveFolder(c, workspaceId, root, {
          atlasWorkspace: workspaceId,
        });
  if (existingWs.length !== 1) {
    const recheck = await c.list(
      `name = ${driveQuote(workspaceId)} and mimeType = '${GDRIVE_FOLDER_MIME}' and ${driveQuote(root)} in parents and trashed = false`
    );
    if (recheck.some(isWorkspaceFolderDeleted)) {
      markDeleted();
      throw new WorkspaceDeletedOnDriveError(workspaceId);
    }
  }
  // The common case is an existing workspace. Only missing or duplicate
  // children need the more expensive, race-safe creation/merge path.
  const children = await c.list(
    `mimeType = '${GDRIVE_FOLDER_MIME}' and ${driveQuote(workspace)} in parents and trashed = false`
  );
  const resolve = (name: string) => {
    const matches = children.filter(f => f.name === name);
    return matches.length === 1
      ? matches[0].id
      : ensureDriveFolder(c, name, workspace);
  };
  const [updates, snapshots, blobs] = await Promise.all([
    resolve('updates'),
    resolve('snapshots'),
    resolve('blobs'),
  ]);
  return { root, workspace, updates, snapshots, blobs };
}

/** GDriveSpace state that mergeListing reads and updates. */
export interface ListingContext {
  workspaceId: string;
  deviceId: string;
  deletedDocs: Map<string, DocFileEntry>;
  notifiedDeletedDocs: Set<string>;
  listeners: Set<(change: SpaceChange) => void | Promise<void>>;
  docDeleteListeners: Set<(docId: string) => void | Promise<void>>;
  isDocDeleted: (docId: string) => boolean;
}

/** mergeListing's arguments after the context. */
export type ListingArgs = [
  index: Map<string, DocFileEntry>,
  files: DriveFile[],
  full: boolean,
  silent: boolean,
  kind: SpaceChange['kind'],
];

/**
 * Fold one folder listing into `index`; returns the listener deliveries for
 * changed files. A failed delivery rolls its index entry back.
 */
export function mergeListing(
  ctx: ListingContext,
  index: Map<string, DocFileEntry>,
  files: DriveFile[],
  full: boolean,
  silent: boolean,
  kind: SpaceChange['kind']
) {
  const seen = new Set<string>();
  const deliveries: (() => Promise<unknown>)[] = [];
  for (const file of files) {
    const entry = toDocEntry(file);
    if (!entry) continue;
    seen.add(entry.id);
    if (entry.deleted && entry.docId !== ctx.workspaceId) {
      const prevTomb = ctx.deletedDocs.get(entry.docId);
      if (!prevTomb || entry.ts >= prevTomb.ts) {
        ctx.deletedDocs.set(entry.docId, entry);
      }
      index.set(entry.id, entry);
      const alreadyNotified = ctx.notifiedDeletedDocs.has(entry.docId);
      if (!alreadyNotified && !silent && entry.dev !== ctx.deviceId) {
        deliveries.push(() =>
          Promise.all(
            Array.from(ctx.docDeleteListeners, async listener =>
              listener(entry.docId)
            )
          ).then(() => {
            ctx.notifiedDeletedDocs.add(entry.docId);
          })
        );
      }
      continue;
    }
    const prev = index.get(entry.id);
    index.set(entry.id, entry);
    if (ctx.isDocDeleted(entry.docId)) continue;
    // Compaction may replace a snapshot without advancing its logical
    // clock when an offline device contributes an older update.
    const changed =
      !prev || prev.ts !== entry.ts || prev.modifiedMs !== entry.modifiedMs;
    if (changed && !silent && entry.dev !== ctx.deviceId) {
      deliveries.push(() =>
        Promise.all(
          Array.from(ctx.listeners, async listener => listener({ kind, entry }))
        ).catch(error => {
          if (index.get(entry.id) === entry) {
            if (prev) index.set(entry.id, prev);
            else index.delete(entry.id);
          }
          throw error;
        })
      );
    }
  }
  if (full) {
    // Deleting the current key while iterating a Map is safe.
    for (const id of index.keys()) {
      if (!seen.has(id)) index.delete(id);
    }
  }
  return deliveries;
}

/**
 * Fold a listing of blob files into `space.blobs`. `idsBeforeList` (full
 * listings only) holds the file ids indexed before the listing started: one that
 * is no longer listed was deleted by another device. Compared by file, not by
 * key, because a blob deleted and uploaded again is a new file under the same key.
 * Blobs uploaded while the listing ran are not in it and stay.
 */
export function applyBlobListing(
  space: {
    blobs: Map<string, BlobFileEntry>;
    deletedBlobFiles: ReadonlySet<string>;
  },
  blobFiles: DriveFile[],
  idsBeforeList: ReadonlySet<string> | null
) {
  const { blobs, deletedBlobFiles } = space;
  if (idsBeforeList) {
    const listed = new Set(blobFiles.map(file => file.id));
    for (const [key, { id }] of blobs) {
      if (idsBeforeList.has(id) && !listed.has(id)) blobs.delete(key);
    }
  }
  for (const file of blobFiles) {
    if (deletedBlobFiles.has(file.id)) continue;
    const createdAt = new Date(file.createdTime ?? Date.now());
    const prev = blobs.get(file.name);
    const addedAt = blobAddedAt(file);
    if (prev && prev.addedAt > addedAt) addedAt.setTime(prev.addedAt.getTime());
    // Converge on the oldest duplicate blob file across all devices.
    if (
      prev &&
      (prev.createdAt.getTime() < createdAt.getTime() ||
        (prev.createdAt.getTime() === createdAt.getTime() &&
          prev.id.localeCompare(file.id) <= 0))
    ) {
      if (addedAt > prev.addedAt) blobs.set(file.name, { ...prev, addedAt });
      continue;
    }
    blobs.set(file.name, {
      id: file.id,
      key: file.name,
      mime: file.mimeType ?? 'application/octet-stream',
      size: Number(file.size ?? -1),
      createdAt,
      addedAt,
    });
  }
}
