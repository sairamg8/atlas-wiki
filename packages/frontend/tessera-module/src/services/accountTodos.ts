import {
  createBlankSnapshot,
  sanitizeSnapshot,
  type PersistedSyncState,
  type TesseraSnapshot,
} from '@tessera/core';

import {
  SNAPSHOT_STORAGE_KEY,
  SYNC_STATE_STORAGE_KEY,
  normalizeSnapshot,
} from './clientStorageSnapshot.ts';
import { idbChange } from './idbStore.ts';

/**
 * The todos on screen belong to one Google account: the one signed in now or,
 * after signing out, the last one. The todos of other accounts wait in
 * IndexedDB until that account signs in again. They never go to the Drive of
 * another account.
 */
export interface AccountTodos {
  snapshot: TesseraSnapshot;
  syncState: PersistedSyncState;
}

const storageKey = (account: string) => `tessera_flow_account_v1:${account}`;

export function normalizeAccount(email?: string | null): string | null {
  const account = email?.trim().toLowerCase();
  // Shown while the address is not known, see applySyncedResult.
  return account && account !== 'google user' ? account : null;
}

/** The account these todos belong to; null before the first sign-in. */
export function todosAccount(syncState: PersistedSyncState): string | null {
  return normalizeAccount(syncState.account ?? syncState.lastSyncedAccount);
}

/**
 * Puts the todos of the last account away and returns those of `account`, empty
 * when it is new here. Null when they could not be put away: nothing changed
 * then. `moved` is false when another tab has done it already.
 */
export async function openAccountTodos(
  account: string,
  current: AccountTodos
): Promise<(AccountTodos & { moved: boolean }) | null> {
  let opened: AccountTodos | undefined;
  let moved = false;
  const saved = await idbChange(
    [SNAPSHOT_STORAGE_KEY, SYNC_STATE_STORAGE_KEY, storageKey(account)],
    ([snapshot, syncState, waiting]) => {
      // Storage and not this tab decides whose todos these are: another tab may have been first.
      const stored =
        snapshot && syncState
          ? ({ snapshot, syncState } as AccountTodos)
          : current;
      const owner = todosAccount(stored.syncState);
      if (owner === account) {
        opened = stored;
        return {};
      }
      const from = todosAccount(current.syncState)!;
      // This tab can be ahead when its last save failed. Only it knows the focus timer.
      const own = !owner || owner === from;
      const newest =
        own && current.snapshot.updatedAt > stored.snapshot.updatedAt
          ? current.snapshot
          : stored.snapshot;
      opened = (waiting as AccountTodos | undefined) ?? {
        snapshot: createBlankSnapshot(),
        syncState: {
          deviceId: current.syncState.deviceId,
          localSeq: 0,
          lastSyncedSeq: 0,
          lastSyncedFileId: null,
          lastSyncedRevId: null,
          account,
          baseSnapshot: null,
        },
      };
      moved = true;
      return {
        [storageKey(owner ?? from)]: {
          snapshot: own
            ? {
                ...newest,
                activeFocus: current.snapshot.activeFocus,
                activeFocusUpdatedAt: current.snapshot.activeFocusUpdatedAt,
              }
            : newest,
          syncState: stored.syncState,
        },
        [SNAPSHOT_STORAGE_KEY]: opened.snapshot,
        [SYNC_STATE_STORAGE_KEY]: opened.syncState,
      };
    }
  );
  if (!saved || !opened) return null;
  return {
    snapshot: normalizeSnapshot(sanitizeSnapshot(opened.snapshot)),
    syncState: opened.syncState,
    moved,
  };
}
