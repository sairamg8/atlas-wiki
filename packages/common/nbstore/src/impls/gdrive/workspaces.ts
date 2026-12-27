import { GDRIVE_FOLDER_MIME, GDRIVE_ROOT_FOLDER_NAME } from './api';
import { type DriveClient, type DriveFile, driveQuote } from './drive-client';
import { ensureDriveFolder, folderQuery, winnerFirst } from './folders';

/** A workspace found in the user's Drive (for "Open from Google Drive"). */
export interface DriveWorkspaceInfo {
  id: string;
  name: string;
  createdAt: Date;
}

export interface DriveWorkspaceStates {
  active: DriveWorkspaceInfo[];
  deletedIds: string[];
}

export class WorkspaceDeletedOnDriveError extends Error {
  constructor(readonly workspaceId: string) {
    super(`Workspace "${workspaceId}" was deleted on Google Drive.`);
    this.name = 'SPACE_ACCESS_DENIED';
  }
}

export function isWorkspaceFolderDeleted(file: DriveFile): boolean {
  const ts = Number(file.appProperties?.atlasDeletedAt ?? 0);
  return Number.isFinite(ts) && ts > 0;
}

async function findRoots(client: DriveClient, signal?: AbortSignal) {
  const roots = await client.list(
    folderQuery(GDRIVE_ROOT_FOLDER_NAME, null),
    signal
  );
  return roots.sort(winnerFirst);
}

/** Recursively delete every file and subfolder inside `folderId`. */
export async function emptyDriveFolder(
  client: DriveClient,
  folderId: string,
  signal?: AbortSignal
): Promise<void> {
  const children = await client.list(
    `${driveQuote(folderId)} in parents and trashed = false`,
    signal
  );
  for (const child of children) {
    if (child.mimeType === GDRIVE_FOLDER_MIME) {
      await emptyDriveFolder(client, child.id, signal);
    }
    await client.delete(child.id, signal);
  }
}

/**
 * List both active and tombstoned workspaces across all matching root folders
 * so a deleted workspace propagates reliably to every signed-in device.
 */
export async function listDriveWorkspaceStates(
  client: DriveClient,
  signal?: AbortSignal
): Promise<DriveWorkspaceStates> {
  const roots = await findRoots(client, signal);
  if (roots.length === 0) return { active: [], deletedIds: [] };
  const folderLists = await Promise.all(
    roots.map(r =>
      client.list(
        `mimeType = '${GDRIVE_FOLDER_MIME}' and ${driveQuote(r.id)} in parents and trashed = false`,
        signal
      )
    )
  );
  const folders = folderLists.flat();
  const byId = new Map<string, DriveWorkspaceInfo>();
  const deleted = new Set<string>();
  for (const folder of folders) {
    const id = folder.appProperties?.atlasWorkspace ?? folder.name;
    if (!id) continue;
    if (isWorkspaceFolderDeleted(folder)) {
      deleted.add(id);
      byId.delete(id);
      continue;
    }
    if (deleted.has(id)) continue;
    const createdAt = new Date(folder.createdTime ?? 0);
    const prev = byId.get(id);
    if (prev && prev.createdAt <= createdAt) continue;
    byId.set(id, {
      id,
      name: folder.appProperties?.atlasName || id,
      createdAt,
    });
  }
  return {
    active: [...byId.values()].sort((a, b) => a.name.localeCompare(b.name)),
    deletedIds: [...deleted].sort(),
  };
}

/** List active workspaces synced to Drive by any device of this Google account. */
export async function listDriveWorkspaces(
  client: DriveClient,
  signal?: AbortSignal
): Promise<DriveWorkspaceInfo[]> {
  const { active } = await listDriveWorkspaceStates(client, signal);
  return active;
}

/**
 * Tombstone a workspace on Google Drive and purge all of its document/blob
 * files so storage is freed and other devices delete their local copy instead
 * of re-uploading it.
 */
export async function deleteDriveWorkspace(
  client: DriveClient,
  workspaceId: string,
  deletedAt = Date.now(),
  signal?: AbortSignal
): Promise<void> {
  const root = await ensureDriveFolder(client, GDRIVE_ROOT_FOLDER_NAME, null);
  const folders = (
    await client.list(
      `mimeType = '${GDRIVE_FOLDER_MIME}' and ${driveQuote(root)} in parents and trashed = false`,
      signal
    )
  )
    .filter(
      f =>
        f.name === workspaceId ||
        f.appProperties?.atlasWorkspace === workspaceId
    )
    .sort(winnerFirst);

  const props = {
    atlasWorkspace: workspaceId,
    atlasDeletedAt: String(Math.max(1, deletedAt)),
    atlasName: '',
  };

  if (folders.length === 0) {
    await client.createFolder(workspaceId, root, props);
    return;
  }

  const [keeper, ...duplicates] = folders;
  await client.updateMetadata(keeper.id, { appProperties: props }, signal);
  await emptyDriveFolder(client, keeper.id, signal);
  for (const dup of duplicates) {
    await emptyDriveFolder(client, dup.id, signal);
    await client.delete(dup.id, signal);
  }
}

/** Drive takes 124 bytes of UTF-8 for the key and the value of a property together. */
const NAME_BYTES = 124 - 'atlasName'.length;

/** As much of a name as Drive takes, without a part of a character at the end. */
function driveName(name: string) {
  let end = 0;
  let bytes = 0;
  for (const { index, segment } of new Intl.Segmenter().segment(name)) {
    bytes += new TextEncoder().encode(segment).length;
    if (bytes > NAME_BYTES) break;
    end = index + segment.length;
  }
  return name.slice(0, end);
}

/**
 * Save the workspace's display name on its Drive folder so other devices can
 * show it before downloading anything. Refuses to resurrect a tombstoned folder.
 */
export async function setDriveWorkspaceName(
  client: DriveClient,
  workspaceId: string,
  name: string
) {
  const roots = await findRoots(client);
  if (roots.length > 0) {
    const lists = await Promise.all(
      roots.map(r => client.list(folderQuery(workspaceId, r.id)))
    );
    if (lists.flat().some(isWorkspaceFolderDeleted)) {
      return;
    }
  }
  const ensuredRoot =
    roots[0]?.id ??
    (await ensureDriveFolder(client, GDRIVE_ROOT_FOLDER_NAME, null));
  const props = { atlasWorkspace: workspaceId, atlasName: driveName(name) };
  const folder = await ensureDriveFolder(
    client,
    workspaceId,
    ensuredRoot,
    props
  );
  const check = await client.list(folderQuery(workspaceId, ensuredRoot));
  if (check.some(isWorkspaceFolderDeleted)) {
    return;
  }
  await client.updateMetadata(folder, { appProperties: props });
}

/**
 * Write a doc tombstone (`.ytomb`) directly to Drive and delete any older
 * update/snapshot files for that doc. Used to flush offline doc deletions
 * even when the workspace is not currently open.
 */
export async function tombstoneDriveDoc(
  client: DriveClient,
  workspaceId: string,
  docId: string,
  deletedAt = Date.now(),
  signal?: AbortSignal
): Promise<boolean> {
  if (!docId || docId === workspaceId) return true;
  const roots = await findRoots(client, signal);
  if (roots.length === 0) return false;
  const wsLists = await Promise.all(
    roots.map(r => client.list(folderQuery(workspaceId, r.id), signal))
  );
  const wsFolders = wsLists.flat();
  if (wsFolders.some(isWorkspaceFolderDeleted)) {
    return true;
  }
  if (wsFolders.length === 0) {
    return false;
  }
  const wsId = wsFolders.sort(winnerFirst)[0].id;
  const children = await client.list(
    `mimeType = '${GDRIVE_FOLDER_MIME}' and ${driveQuote(wsId)} in parents and trashed = false`,
    signal
  );
  // A workspace can be partially initialized. Persist a marker before
  // removing any bytes, even if no snapshot has ever been written.
  const snapshots = children.filter(f => f.name === 'snapshots');
  const snapshotsId =
    snapshots.length === 1
      ? snapshots[0].id
      : await ensureDriveFolder(client, 'snapshots', wsId);
  const updates = children.filter(f => f.name === 'updates').map(f => f.id);
  await client.upload(
    {
      name: `${docId}-pending.ytomb`,
      parentId: snapshotsId,
      appProperties: {
        doc: docId,
        ts: String(Math.max(1, deletedAt)),
        dev: 'pending-delete',
        del: '1',
      },
    },
    new Uint8Array(),
    signal
  );
  for (const folderId of [...updates, snapshotsId]) {
    const files = await client.list(
      `${driveQuote(folderId)} in parents and trashed = false`,
      signal
    );
    for (const file of files) {
      // Two concurrent flushes must never delete each other's markers.
      if (file.appProperties?.del === '1') continue;
      if (file.appProperties?.doc === docId) {
        await client.delete(file.id, signal);
      }
    }
  }
  return true;
}
