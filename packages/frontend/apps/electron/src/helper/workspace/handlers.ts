import path from 'node:path';

import {
  DocStorage,
  parseWorkspaceRootDocMeta,
  ValidationResult,
} from '@affine/native';
import { parseUniversalId } from '@affine/nbstore';
import fs from 'fs-extra';
import { nanoid } from 'nanoid';

import {
  normalizeWorkspaceIdForPath,
  resolveExistingPathInBase,
} from '../../shared/utils';
import { logger } from '../logger';
import { getDocStoragePool } from '../nbstore';
import { ensureSQLiteDisconnected } from '../nbstore/v1/ensure-db';
import { WorkspaceSQLiteDB } from '../nbstore/v1/workspace-db-adapter';
import type { WorkspaceMeta } from '../type';
import { fillWorkspaceDir, removeWorkspaceDir } from './dir';
import {
  getDeletedWorkspacesBasePath,
  getSpaceBasePath,
  getSpaceDBPath,
  getWorkspaceBasePathV1,
  getWorkspaceDBPath,
  getWorkspaceMeta,
} from './meta';

async function deleteWorkspaceV1(workspaceId: string) {
  try {
    await ensureSQLiteDisconnected('workspace', workspaceId);
    const basePath = await getWorkspaceBasePathV1('workspace', workspaceId);
    await fs.remove(basePath);
  } catch (error) {
    logger.error('deleteWorkspaceV1', error);
  }
}

/**
 * Permanently delete the workspace data
 */
export async function deleteWorkspace(universalId: string) {
  const { peer, type, id } = parseUniversalId(universalId);
  await deleteWorkspaceV1(id);

  const dbPath = await getSpaceDBPath(peer, type, id);
  try {
    await getDocStoragePool().disconnect(universalId);
    await removeWorkspaceDir(path.dirname(dbPath));
  } catch (e) {
    logger.error('deleteWorkspace', e);
  }
}

/**
 * Move the workspace folder to `deleted-workspaces`
 * At the same time, permanently delete the v1 workspace folder if it's id exists in nbstore,
 * because trashing always happens after full sync from v1 to nbstore.
 */
export async function trashWorkspace(universalId: string) {
  const { peer, type, id } = parseUniversalId(universalId);
  await deleteWorkspaceV1(id);

  const dbPath = await getSpaceDBPath(peer, type, id);
  const basePath = await getDeletedWorkspacesBasePath();
  const movedPath = path.join(basePath, normalizeWorkspaceIdForPath(id));
  const originalPath = path.dirname(dbPath);
  if (!(await fs.pathExists(originalPath))) return;
  try {
    const pool = getDocStoragePool();
    // Fails for a damaged database, and for a workspace that is not open now
    // (deleted on another device). Both can go: the WAL file moves along.
    await pool.checkpoint(universalId).catch(() => {});
    await pool.disconnect(universalId).catch(() => {});
    await fs.remove(movedPath);
    try {
      // A rename needs no free space and is done completely or not at all.
      await fs.rename(originalPath, movedPath);
      // The list of archived workspaces shows this as the day it was deleted.
      const now = new Date();
      await fs
        .utimes(path.join(movedPath, 'storage.db'), now, now)
        .catch(() => {});
      return;
    } catch (error) {
      logger.warn('trashWorkspace: copy, because the move failed', error);
    }
    // todo(@pengx17): it seems the db file is still being used at the point
    // on windows so that it cannot be moved. we will fallback to copy the dir instead.
    try {
      await fs.copy(originalPath, movedPath);
    } catch (error) {
      // Half a backup would hide the complete original.
      await fs.remove(movedPath);
      throw error;
    }
  } catch (error) {
    logger.error('trashWorkspace', error);
    throw error;
  }
  // If the original still cannot be removed, it stays hidden from
  // listLocalWorkspaceIds while its backup exists and is removed together
  // with the backup in deleteBackupWorkspace.
  await removeWorkspaceDir(originalPath).catch(error => {
    logger.error('trashWorkspace', error);
  });
}

export async function storeWorkspaceMeta(
  workspaceId: string,
  meta: Partial<WorkspaceMeta>
) {
  try {
    const basePath = await getWorkspaceBasePathV1('workspace', workspaceId);
    await fs.ensureDir(basePath);
    const metaPath = path.join(basePath, 'meta.json');
    const currentMeta = await getWorkspaceMeta('workspace', workspaceId);
    const newMeta = {
      ...currentMeta,
      ...meta,
    };
    await fs.writeJSON(metaPath, newMeta);
  } catch (err) {
    logger.error('storeWorkspaceMeta failed', err);
  }
}

export async function listLocalWorkspaceIds(): Promise<string[]> {
  const localWorkspaceBasePath = path.join(
    await getSpaceBasePath('workspace'),
    'local'
  );
  if (!(await fs.pathExists(localWorkspaceBasePath))) {
    return [];
  }

  const deletedWorkspaceBasePath = await getDeletedWorkspacesBasePath();
  const deletedWorkspaceIds = new Set<string>(
    (await fs.readdir(deletedWorkspaceBasePath).catch(() => [])).filter(Boolean)
  );

  const entries = await fs.readdir(localWorkspaceBasePath);
  const ids = await Promise.all(
    entries.map(async entry => {
      if (deletedWorkspaceIds.has(entry)) {
        return null;
      }
      const workspacePath = path.join(localWorkspaceBasePath, entry);
      const stat = await fs.stat(workspacePath).catch(() => null);
      if (!stat?.isDirectory()) {
        return null;
      }
      if (!(await fs.pathExists(path.join(workspacePath, 'storage.db')))) {
        return null;
      }
      return entry;
    })
  );

  return ids.filter((id): id is string => typeof id === 'string');
}

type WorkspaceDocMeta = {
  id: string;
  name: string;
  avatar: Uint8Array | null;
  fileSize: number;
  updatedAt: Date;
  createdAt: Date;
  docCount: number;
  dbPath: string;
};

async function getWorkspaceDocMetaV1(
  workspaceId: string,
  dbPath: string
): Promise<WorkspaceDocMeta | null> {
  try {
    await using db = new WorkspaceSQLiteDB(dbPath, workspaceId);
    await db.init();
    await db.checkpoint();
    const meta = await db.getWorkspaceMeta();
    if (meta.pageCount == null) {
      return null;
    }
    const dbFileSize = await fs.stat(dbPath);
    return {
      id: workspaceId,
      name: meta.name ?? '',
      avatar: meta.avatar ? await db.getBlob(meta.avatar) : null,
      fileSize: dbFileSize.size,
      updatedAt: dbFileSize.mtime,
      createdAt: dbFileSize.birthtime,
      docCount: meta.pageCount,
      dbPath,
    };
  } catch {
    // ignore
  }
  return null;
}

async function getWorkspaceDocMeta(
  workspaceId: string,
  dbPath: string
): Promise<WorkspaceDocMeta | null> {
  const pool = getDocStoragePool();
  try {
    const { snapshot, updates: pendingUpdates } =
      await pool.readDocRecordsReadonly(dbPath, workspaceId);
    if (snapshot || pendingUpdates.length) {
      const meta = parseWorkspaceRootDocMeta([
        ...(snapshot ? [snapshot.bin] : []),
        ...pendingUpdates.map(update => update.bin),
      ]);
      if (meta.pageCount == null) {
        throw new Error('Missing workspace pages metadata');
      }
      const dbFileStat = await fs.stat(dbPath);
      const blob = meta.avatar
        ? await pool.readBlobReadonly(dbPath, meta.avatar)
        : null;
      return {
        id: workspaceId,
        name: meta.name ?? '',
        avatar: blob ? blob.data : null,
        fileSize: dbFileStat.size,
        updatedAt: dbFileStat.mtime,
        createdAt: dbFileStat.birthtime,
        docCount: meta.pageCount,
        dbPath,
      };
    }
  } catch {
    // try using v1
    return await getWorkspaceDocMetaV1(workspaceId, dbPath);
  }
  return null;
}

export async function getDeletedWorkspaces() {
  const basePath = await getDeletedWorkspacesBasePath();
  // The folder is made with the first deleted workspace.
  const directories = await fs.readdir(basePath).catch(() => []);
  const workspaceEntries = await Promise.all(
    directories.map(async dir => {
      // One folder without a database must not hide all the others.
      const dbfileStats = await fs
        .stat(path.join(basePath, dir, 'storage.db'))
        .catch(() => null);
      return dbfileStats && { id: dir, mtime: new Date(dbfileStats.mtime) };
    })
  );

  const workspaceIds = workspaceEntries
    .filter(v => v !== null)
    .sort((a, b) => b.mtime.getTime() - a.mtime.getTime())
    .map(entry => entry.id);

  const items: WorkspaceDocMeta[] = [];

  // todo(@pengx17): add cursor based pagination
  for (const id of workspaceIds) {
    const dbPath = path.join(basePath, id, 'storage.db');
    const meta = await getWorkspaceDocMeta(id, dbPath);
    if (meta) {
      items.push(meta);
      continue;
    }
    logger.warn('getDeletedWorkspaces', `No meta found for ${id}`);
    const stats = await fs.stat(dbPath).catch(() => null);
    if (!stats) continue;
    // Listed all the same: there is no other way to delete it.
    items.push({
      id,
      name: 'Unreadable workspace',
      avatar: null,
      fileSize: stats.size,
      updatedAt: stats.mtime,
      createdAt: stats.birthtime,
      docCount: 0,
      dbPath,
    });
  }

  return {
    items: items,
  };
}

async function importLegacyWorkspaceDb(
  originalPath: string,
  workspaceId: string
) {
  const { SqliteConnection } = await import('@affine/native');

  const validationResult = await SqliteConnection.validate(originalPath);
  if (validationResult !== ValidationResult.Valid) {
    return {};
  }

  const connection = new SqliteConnection(originalPath);
  if (!(await connection.validateImportSchema())) {
    return {};
  }

  const internalFilePath = await getWorkspaceDBPath('workspace', workspaceId);
  await fillWorkspaceDir(internalFilePath, () =>
    connection.vacuumInto(internalFilePath)
  );
  logger.info(
    `recoverBackupWorkspace, vacuum: ${originalPath} -> ${internalFilePath}`
  );

  await storeWorkspaceMeta(workspaceId, {
    id: workspaceId,
    mainDBPath: internalFilePath,
  });

  return {
    workspaceId,
  };
}

async function importWorkspaceDb(originalPath: string) {
  const workspaceId = nanoid(10);
  const storage = new DocStorage(originalPath);

  if (!(await storage.validate())) {
    return await importLegacyWorkspaceDb(originalPath, workspaceId);
  }

  if (!(await storage.validateImportSchema())) {
    return {};
  }

  const internalFilePath = await getSpaceDBPath(
    'local',
    'workspace',
    workspaceId
  );
  await fillWorkspaceDir(internalFilePath, async () => {
    await storage.vacuumInto(internalFilePath);
    await new DocStorage(internalFilePath).setSpaceId(workspaceId);
  });
  logger.info(
    `recoverBackupWorkspace, vacuum: ${originalPath} -> ${internalFilePath}`
  );

  return {
    workspaceId,
  };
}

export async function deleteBackupWorkspace(id: string) {
  // Remove what trashWorkspace could not remove before the backup that hides
  // it, so a failure keeps the workspace in the backup list instead of bringing
  // it back as a local workspace.
  const leftoverPath = path.dirname(
    await getSpaceDBPath('local', 'workspace', id)
  );
  await removeWorkspaceDir(leftoverPath);

  const basePath = await getDeletedWorkspacesBasePath();
  const workspacePath = path.join(basePath, normalizeWorkspaceIdForPath(id));
  await fs.remove(workspacePath);
  logger.info(
    'deleteBackupWorkspace',
    `Deleted backup workspace: ${workspacePath}`
  );
}

export async function recoverBackupWorkspace(id: string) {
  const basePath = await getDeletedWorkspacesBasePath();
  const workspacePath = path.join(basePath, normalizeWorkspaceIdForPath(id));
  const dbPath = await resolveExistingPathInBase(
    basePath,
    path.join(workspacePath, 'storage.db'),
    { label: 'backup workspace filepath' }
  );

  return await importWorkspaceDb(dbPath);
}
