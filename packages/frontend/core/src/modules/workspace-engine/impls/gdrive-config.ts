import { safeLocalStorage } from '../../storage/impls/safe-storage';

/**
 * Atlas: which local workspaces sync with Google Drive, as
 * `{ [workspaceId]: true }`, plus account active state and durable pending
 * workspace deletion tombstones so offline workspace deletes never resurrect.
 *
 * Electron: kept in the global state shared by every window and the nbstore
 * worker host. Android (one window): kept in localStorage. Web: never syncs.
 */
const GDRIVE_SYNC_STORAGE_KEY = 'workspace-engine:gdrive-sync:v1';
const GDRIVE_ACCOUNT_ACTIVE_KEY = 'workspace-engine:gdrive-account-active:v1';
const GDRIVE_ACCOUNT_EMAIL_KEY = 'workspace-engine:gdrive-account-email:v1';
const GDRIVE_DELETED_WORKSPACES_KEY =
  'workspace-engine:gdrive-deleted-workspaces:v1';
const GDRIVE_DELETED_WORKSPACES_BY_ACCOUNT_KEY =
  'workspace-engine:gdrive-deleted-workspaces-by-account:v1';
const GDRIVE_DELETED_DOCS_BY_ACCOUNT_KEY =
  'workspace-engine:gdrive-deleted-docs-by-account:v1';
const GDRIVE_PENDING_NAMES_KEY = 'workspace-engine:gdrive-pending-names:v1';
const DEFAULT_ACCOUNT_KEY = '__default__';

type SyncMap = Record<string, true>;
export type DeletedWorkspacesMap = Record<string, number>;
type DeletedByAccountMap = Record<string, DeletedWorkspacesMap>;
type DeletedDocsMap = Record<string, Record<string, number>>;
type DeletedDocsByAccountMap = Record<string, DeletedDocsMap>;

function normalizeAccountKey(email?: string | null): string {
  const trimmed = (email ?? '').trim().toLowerCase();
  return trimmed || DEFAULT_ACCOUNT_KEY;
}

type GlobalStateStorageLike = {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): void;
};

function getElectronGlobalStateStorage(): GlobalStateStorageLike | null {
  if (!BUILD_CONFIG.isElectron) {
    return null;
  }
  const sharedStorage = (
    globalThis as {
      __sharedStorage?: { globalState?: GlobalStateStorageLike };
    }
  ).__sharedStorage;
  return sharedStorage?.globalState ?? null;
}

export function readKey(key: string, fallbackJson: string): unknown {
  const electron = getElectronGlobalStateStorage();
  if (electron) return electron.get<unknown>(key);
  if (!BUILD_CONFIG.isAndroid) return undefined;
  try {
    return JSON.parse(safeLocalStorage.getItem(key) ?? fallbackJson);
  } catch {
    return undefined;
  }
}

export function writeKey(key: string, value: unknown) {
  const electron = getElectronGlobalStateStorage();
  if (electron) {
    electron.set(key, value);
    return;
  }
  if (!BUILD_CONFIG.isAndroid) return;
  safeLocalStorage.setItem(key, JSON.stringify(value));
}

function normalize(value: unknown): SyncMap {
  if (!value || typeof value !== 'object') {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, on]) => typeof id === 'string' && id.length > 0 && on === true
    )
  ) as SyncMap;
}

function normalizeDeletedMap(value: unknown): DeletedWorkspacesMap {
  if (!value || typeof value !== 'object') {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, ts]) =>
        typeof id === 'string' &&
        id.length > 0 &&
        typeof ts === 'number' &&
        Number.isFinite(ts) &&
        ts > 0
    )
  ) as DeletedWorkspacesMap;
}

export function getGDriveSyncEnabled(workspaceId: string): boolean {
  return (
    normalize(readKey(GDRIVE_SYNC_STORAGE_KEY, '{}'))[workspaceId] === true
  );
}

export function setGDriveSyncEnabled(workspaceId: string, enabled: boolean) {
  const map = normalize(readKey(GDRIVE_SYNC_STORAGE_KEY, '{}'));
  if (enabled) {
    map[workspaceId] = true;
  } else {
    delete map[workspaceId];
  }
  writeKey(GDRIVE_SYNC_STORAGE_KEY, map);
}

/** A name given to the workspace here that Drive does not have yet. */
export function getPendingWorkspaceName(workspaceId: string): string | null {
  const names = readKey(GDRIVE_PENDING_NAMES_KEY, '{}');
  return (names as Record<string, string> | undefined)?.[workspaceId] ?? null;
}

export function setPendingWorkspaceName(
  workspaceId: string,
  name: string | null
) {
  const names = {
    ...(readKey(GDRIVE_PENDING_NAMES_KEY, '{}') as object | undefined),
  } as Record<string, string>;
  if (name === null) delete names[workspaceId];
  else names[workspaceId] = name;
  writeKey(GDRIVE_PENDING_NAMES_KEY, names);
}

export function getGDriveAccountActive(): boolean {
  return readKey(GDRIVE_ACCOUNT_ACTIVE_KEY, 'false') === true;
}

/**
 * The account signed in now or, after signing out, the last one: a delete made
 * while signed out waits for the account that has the workspace.
 */
export function getGDriveAccountEmail(): string | null {
  const raw = readKey(GDRIVE_ACCOUNT_EMAIL_KEY, 'null');
  return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
}

export function setGDriveAccountActive(active: boolean, email?: string | null) {
  writeKey(GDRIVE_ACCOUNT_ACTIVE_KEY, active);
  if (active && email) {
    writeKey(GDRIVE_ACCOUNT_EMAIL_KEY, email.trim().toLowerCase());
  }
}

function readDeletedByAccount(): DeletedByAccountMap {
  const raw = readKey(GDRIVE_DELETED_WORKSPACES_BY_ACCOUNT_KEY, '{}');
  if (!raw || typeof raw !== 'object') return {};
  const out: DeletedByAccountMap = {};
  for (const [acct, val] of Object.entries(raw)) {
    const normalized = normalizeDeletedMap(val);
    if (Object.keys(normalized).length > 0) out[acct] = normalized;
  }
  return out;
}

function resolveAccountKey(accountEmail?: string | null): string {
  if (accountEmail !== undefined) return normalizeAccountKey(accountEmail);
  return normalizeAccountKey(getGDriveAccountEmail());
}

export function getPendingDeletedWorkspaces(
  accountEmail?: string | null
): DeletedWorkspacesMap {
  const key = resolveAccountKey(accountEmail);
  const byAccount = readDeletedByAccount();
  const scoped = byAccount[key] ?? {};
  // Migrate any legacy unscoped entries only into the default/current lookup when empty.
  if (Object.keys(scoped).length === 0 && key === DEFAULT_ACCOUNT_KEY) {
    return normalizeDeletedMap(readKey(GDRIVE_DELETED_WORKSPACES_KEY, '{}'));
  }
  return { ...scoped };
}

export function addPendingDeletedWorkspace(
  workspaceId: string,
  deletedAt = Date.now(),
  accountEmail?: string | null
) {
  const key = resolveAccountKey(accountEmail);
  const byAccount = readDeletedByAccount();
  const map = byAccount[key] ?? {};
  map[workspaceId] = Math.max(map[workspaceId] ?? 0, deletedAt, 1);
  byAccount[key] = map;
  writeKey(GDRIVE_DELETED_WORKSPACES_BY_ACCOUNT_KEY, byAccount);
  if (key === DEFAULT_ACCOUNT_KEY) {
    writeKey(GDRIVE_DELETED_WORKSPACES_KEY, map);
  }
}

export function removePendingDeletedWorkspace(
  workspaceId: string,
  accountEmail?: string | null
) {
  const key = resolveAccountKey(accountEmail);
  const byAccount = readDeletedByAccount();
  const map = byAccount[key];
  if (map && workspaceId in map) {
    delete map[workspaceId];
    if (Object.keys(map).length === 0) delete byAccount[key];
    writeKey(GDRIVE_DELETED_WORKSPACES_BY_ACCOUNT_KEY, byAccount);
  }
  if (key === DEFAULT_ACCOUNT_KEY) {
    const legacy = normalizeDeletedMap(
      readKey(GDRIVE_DELETED_WORKSPACES_KEY, '{}')
    );
    if (workspaceId in legacy) {
      delete legacy[workspaceId];
      writeKey(GDRIVE_DELETED_WORKSPACES_KEY, legacy);
    }
  }
}

/** The workspace is on this device again, so no account may lose it now. */
export function cancelPendingDeletedWorkspace(workspaceId: string) {
  const byAccount = readDeletedByAccount();
  if (!Object.values(byAccount).some(map => workspaceId in map)) return;
  for (const map of Object.values(byAccount)) delete map[workspaceId];
  writeKey(GDRIVE_DELETED_WORKSPACES_BY_ACCOUNT_KEY, byAccount);
}

function readDeletedDocsByAccount(): DeletedDocsByAccountMap {
  const raw = readKey(GDRIVE_DELETED_DOCS_BY_ACCOUNT_KEY, '{}');
  if (!raw || typeof raw !== 'object') return {};
  const out: DeletedDocsByAccountMap = {};
  for (const [acct, wsMap] of Object.entries(raw)) {
    if (!wsMap || typeof wsMap !== 'object') continue;
    const cleanWs: DeletedDocsMap = {};
    for (const [wsId, docs] of Object.entries(wsMap)) {
      const normalized = normalizeDeletedMap(docs);
      if (Object.keys(normalized).length > 0) cleanWs[wsId] = normalized;
    }
    if (Object.keys(cleanWs).length > 0) out[acct] = cleanWs;
  }
  return out;
}

export function getPendingDeletedDocs(
  accountEmail?: string | null
): DeletedDocsMap {
  const key = resolveAccountKey(accountEmail);
  const byAccount = readDeletedDocsByAccount();
  return byAccount[key] ?? {};
}

export function addPendingDeletedDoc(
  workspaceId: string,
  docId: string,
  deletedAt = Date.now(),
  accountEmail?: string | null
) {
  const key = resolveAccountKey(accountEmail);
  const byAccount = readDeletedDocsByAccount();
  const wsMap = byAccount[key] ?? {};
  const docs = wsMap[workspaceId] ?? {};
  docs[docId] = Math.max(docs[docId] ?? 0, deletedAt, 1);
  wsMap[workspaceId] = docs;
  byAccount[key] = wsMap;
  writeKey(GDRIVE_DELETED_DOCS_BY_ACCOUNT_KEY, byAccount);
}

export function removePendingDeletedDoc(
  workspaceId: string,
  docId: string,
  accountEmail?: string | null
) {
  const key = resolveAccountKey(accountEmail);
  const byAccount = readDeletedDocsByAccount();
  const wsMap = byAccount[key];
  const docs = wsMap?.[workspaceId];
  if (!docs || !(docId in docs)) return;
  delete docs[docId];
  if (Object.keys(docs).length === 0) delete wsMap[workspaceId];
  if (Object.keys(wsMap).length === 0) delete byAccount[key];
  writeKey(GDRIVE_DELETED_DOCS_BY_ACCOUNT_KEY, byAccount);
}

export const GDRIVE_SYNC_GLOBAL_STATE_KEY = GDRIVE_SYNC_STORAGE_KEY;
