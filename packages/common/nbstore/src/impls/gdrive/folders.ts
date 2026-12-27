import {
  GDRIVE_FOLDER_MIME,
  GDRIVE_OLD_ROOT_FOLDER_NAME,
  GDRIVE_ROOT_FOLDER_NAME,
} from './api';
import { type DriveClient, type DriveFile, driveQuote } from './drive-client';

/**
 * Find-or-create for Drive folders that converges on ONE folder.
 *
 * Drive has no unique names: two callers that look up "Atlas Wiki Sync" at
 * the same moment both see nothing and both create it (the settings page, the
 * sync worker and a second device all do this). Left alone, each caller then
 * writes into its own copy and the data is split between them.
 *
 * Rule: the oldest folder wins (createdTime, then id, so every device picks
 * the same one), but a folder with the name of version 1.0.2 comes first: a
 * device that still has that version sees no other. After creating, the caller lists again; any other copy is
 * merged into the winner (its files moved, same-named subfolders merged
 * recursively) and then deleted once empty. File ids never change on a move,
 * so indexes that point at files stay valid.
 */

const inflightByClient = new WeakMap<
  DriveClient,
  Map<string, Promise<string>>
>();

function getClientInflight(client: DriveClient) {
  let map = inflightByClient.get(client);
  if (!map) {
    map = new Map();
    inflightByClient.set(client, map);
  }
  return map;
}

const hasOldName = (file: DriveFile) =>
  Number(file.name === GDRIVE_OLD_ROOT_FOLDER_NAME);

export function winnerFirst(a: DriveFile, b: DriveFile) {
  return (
    hasOldName(b) - hasOldName(a) ||
    (a.createdTime ?? '').localeCompare(b.createdTime ?? '') ||
    a.id.localeCompare(b.id)
  );
}

const parentTerm = (parentId: string | null) =>
  parentId ? driveQuote(parentId) : "'root'";

/** The folder of all workspaces is found by both of its names. */
export function folderQuery(name: string, parentId: string | null) {
  const names =
    name === GDRIVE_ROOT_FOLDER_NAME && !parentId
      ? `(name = ${driveQuote(name)} or name = ${driveQuote(GDRIVE_OLD_ROOT_FOLDER_NAME)})`
      : `name = ${driveQuote(name)}`;
  return `${names} and mimeType = '${GDRIVE_FOLDER_MIME}' and ${parentTerm(parentId)} in parents and trashed = false`;
}

async function listFolders(
  client: DriveClient,
  name: string,
  parentId: string | null
) {
  const found = await client.list(folderQuery(name, parentId));
  return found.sort(winnerFirst);
}

const listChildren = (client: DriveClient, folderId: string) =>
  client.list(`${driveQuote(folderId)} in parents and trashed = false`);

/** Move everything in `fromId` into `toId`, then delete `fromId` if empty. */
export async function mergeDriveFolder(
  client: DriveClient,
  fromId: string,
  toId: string
): Promise<void> {
  for (let round = 0; round < 3; round++) {
    const children = await listChildren(client, fromId);
    if (children.length === 0) {
      await client.delete(fromId);
      return;
    }
    for (const child of children) {
      if (child.mimeType === GDRIVE_FOLDER_MIME) {
        const [target] = await listFolders(client, child.name, toId);
        if (target && target.id !== child.id) {
          const targetProps = target.appProperties ?? {};
          const childProps = child.appProperties ?? {};
          const targetDeletedAt = Number(targetProps.atlasDeletedAt ?? 0);
          const childDeletedAt = Number(childProps.atlasDeletedAt ?? 0);
          const maxDeletedAt = Math.max(
            Number.isFinite(targetDeletedAt) ? targetDeletedAt : 0,
            Number.isFinite(childDeletedAt) ? childDeletedAt : 0
          );
          const mergedProps: Record<string, string> = {
            ...childProps,
            ...targetProps,
          };
          if (maxDeletedAt > 0) {
            mergedProps.atlasDeletedAt = String(maxDeletedAt);
          }
          const needsMetaUpdate = Object.keys(mergedProps).some(
            k => targetProps[k] !== mergedProps[k]
          );
          if (needsMetaUpdate) {
            await client.updateMetadata(target.id, {
              appProperties: mergedProps,
            });
          }
          await mergeDriveFolder(client, child.id, target.id);
          continue;
        }
      }
      await client.move(child.id, toId, fromId);
    }
    // Another writer may have added a file meanwhile: list again.
  }
  // Still not empty after 3 rounds: keep it rather than delete live files.
}

/** Find, create or merge; the winner's id is returned. */
export async function findOrCreateDriveFolder(
  client: DriveClient,
  name: string,
  parentId: string | null,
  appProperties?: Record<string, string>
): Promise<string> {
  let found = await listFolders(client, name, parentId);
  if (found.length === 0) {
    await client.createFolder(name, parentId, appProperties);
    // List again: a concurrent caller may have created one too.
    found = await listFolders(client, name, parentId);
  }
  const [winner, ...copies] = found;
  if (!winner) {
    throw new Error(`Google Drive did not list the new folder "${name}".`);
  }
  let props = winner.appProperties ?? {};
  let deletedAt = Number(props.atlasDeletedAt ?? 0);
  for (const copy of copies) {
    const copyDeletedAt = Number(copy.appProperties?.atlasDeletedAt ?? 0);
    if (copyDeletedAt > deletedAt) deletedAt = copyDeletedAt;
    props = { ...copy.appProperties, ...props };
    await mergeDriveFolder(client, copy.id, winner.id);
  }
  const wanted: Record<string, string> = { ...appProperties, ...props };
  if (deletedAt > 0) {
    wanted.atlasDeletedAt = String(deletedAt);
  }
  const missing = Object.keys(wanted).some(
    k => winner.appProperties?.[k] !== wanted[k]
  );
  if (missing) {
    await client.updateMetadata(winner.id, { appProperties: wanted });
  }
  return winner.id;
}

/**
 * Same as findOrCreateDriveFolder, but callers in this process that ask for
 * the same folder at once share one lookup.
 */
export function ensureDriveFolder(
  client: DriveClient,
  name: string,
  parentId: string | null,
  appProperties?: Record<string, string>
): Promise<string> {
  const inflight = getClientInflight(client);
  const key = `${parentId ?? 'root'}/${name}`;
  let pending = inflight.get(key);
  if (!pending) {
    pending = findOrCreateDriveFolder(
      client,
      name,
      parentId,
      appProperties
    ).finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return pending;
}
