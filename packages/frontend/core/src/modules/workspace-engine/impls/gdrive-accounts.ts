import {
  getGDriveAccountEmail,
  readKey,
  setGDriveAccountActive,
  setGDriveSyncEnabled,
  writeKey,
} from './gdrive-config';

/**
 * Atlas: the Google accounts each workspace on this device belongs to, as
 * `{ [workspaceId]: [email] }`. The app lists and syncs only the workspaces of
 * the account signed in now or, after signing out, the last one. The others
 * stay on the device and show again when their account signs in.
 *
 * A workspace without an entry belongs to the last account, or to the first
 * one that signs in.
 */
const GDRIVE_WORKSPACE_ACCOUNTS_KEY =
  'workspace-engine:gdrive-workspace-accounts:v1';

type AccountsMap = Record<string, string[]>;

const normalize = (email?: string | null) =>
  email?.trim().toLowerCase() || null;

function readAccounts(): AccountsMap {
  const raw = readKey(GDRIVE_WORKSPACE_ACCOUNTS_KEY, '{}');
  return raw && typeof raw === 'object' ? { ...(raw as AccountsMap) } : {};
}

/** `email` empty: the account signed in now or last. */
export function isWorkspaceOfAccount(
  workspaceId: string,
  email?: string | null
): boolean {
  const last = getGDriveAccountEmail();
  const account = normalize(email) ?? last;
  if (!account) return true;
  const accounts = readAccounts()[workspaceId];
  return accounts ? accounts.includes(account) : !last || last === account;
}

/**
 * An account signed in: from now on the list shows its workspaces. `localIds`
 * are all workspaces on this device. True when it is not the last account.
 */
export function openGDriveAccount(
  email: string | null | undefined,
  localIds: string[]
): boolean {
  const last = getGDriveAccountEmail();
  const account = normalize(email);
  const changed = !!account && account !== last;
  if (changed && last) {
    const map = readAccounts();
    for (const id of localIds) {
      map[id] ??= [last];
      if (!map[id].includes(account)) setGDriveSyncEnabled(id, false);
    }
    // First, so that no other tab takes them for workspaces of the new account.
    writeKey(GDRIVE_WORKSPACE_ACCOUNTS_KEY, map);
  }
  setGDriveAccountActive(true, account);
  return changed;
}

/** The Drive of `email` has this workspace too. */
export function addWorkspaceToAccount(
  workspaceId: string,
  email: string | null
) {
  const map = readAccounts();
  const accounts = map[workspaceId];
  const account = normalize(email);
  if (!account || !accounts || accounts.includes(account)) return;
  map[workspaceId] = [...accounts, account];
  writeKey(GDRIVE_WORKSPACE_ACCOUNTS_KEY, map);
}

export function belongsToAnotherAccount(
  workspaceId: string,
  account: string | null
) {
  return readAccounts()[workspaceId]?.some(email => email !== account) ?? false;
}

/** Commit the account change only after local deletion succeeds. */
export function removeWorkspaceFromAccount(
  workspaceId: string,
  account: string | null
) {
  const map = readAccounts();
  if (!map[workspaceId]) return;
  const others = map[workspaceId].filter(email => email !== account);
  if (others.length) map[workspaceId] = others;
  else delete map[workspaceId];
  writeKey(GDRIVE_WORKSPACE_ACCOUNTS_KEY, map);
}
