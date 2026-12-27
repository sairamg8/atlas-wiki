import { GOOGLE_DRIVE_FILES_API, createDriveAuthedFetch } from '@atlas/shared';
import {
  isFocusStateEquivalent,
  isSnapshotEquivalent,
  sanitizeSnapshot,
} from '@tessera/core';
import type { PersistedSyncState, TesseraSnapshot } from '@tessera/core';
import { clockAheadMs } from './driveClock.ts';
import { baseBeforeOverwrite, readUploads } from './driveSyncOverwritten.ts';
import type { DriveSyncProgressEvent } from './driveSyncTypes.ts';

/** Reading and checking the Todos snapshot for syncWithGoogleDrive (driveSync.ts). */

const collections = [
  'items',
  'workspaces',
  'clusters',
  'tethers',
  'sessions',
  'whiteboards',
  'boardTabs',
  'deskTabs',
] as const;

// The local snapshot and its checkpoint are persisted separately. Verify
// their contents once after hydration, then reuse the comparison while the
// immutable collection references are unchanged, including on timer ticks.
const verified = new WeakMap<TesseraSnapshot, TesseraSnapshot>();
export function matchesCheckpoint(
  local: TesseraSnapshot,
  base: TesseraSnapshot
) {
  const previous = verified.get(base);
  if (
    (local.activeFocusUpdatedAt ?? 0) !== (base.activeFocusUpdatedAt ?? 0) ||
    !isFocusStateEquivalent(local.activeFocus, base.activeFocus)
  )
    return false;
  if (previous && collections.every(key => previous[key] === local[key]))
    return true;
  if (!isSnapshotEquivalent(local, base)) return false;
  verified.set(base, local);
  return true;
}

export function readDriveSnapshot(raw: unknown): TesseraSnapshot {
  // Backup import is intentionally forgiving. During sync, dropping an
  // unreadable collection could overwrite the only complete copy on Drive.
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('items' in raw) ||
    !Array.isArray(raw.items)
  ) {
    throw new Error('Invalid Todos snapshot on Drive');
  }
  if ('schemaVersion' in raw && raw.schemaVersion !== 1) {
    throw new Error('Unsupported Todos snapshot version on Drive');
  }
  const fields = raw as Record<string, unknown>;
  for (const key of collections) {
    const list = fields[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new Error(`Invalid ${key} on Drive`);
    const seen = new Set<string>();
    for (const entry of list) {
      if (typeof entry?.id !== 'string' || !entry.id || seen.has(entry.id)) {
        throw new Error(`Invalid or duplicate record in Drive ${key}`);
      }
      seen.add(entry.id);
    }
  }
  return sanitizeSnapshot(raw);
}

/**
 * Download and validate the Drive snapshot. Returns null when the file is
 * gone (404), so the caller can retry.
 */
export async function downloadRemoteSnapshot(
  authedFetch: ReturnType<typeof createDriveAuthedFetch>,
  existingFileId: string,
  onProgress?: (ev: DriveSyncProgressEvent) => void
): Promise<{
  etag: string | null;
  remoteSnapshot: TesseraSnapshot;
  aheadMs: number;
} | null> {
  const dlRes = await authedFetch(
    `${GOOGLE_DRIVE_FILES_API}/${existingFileId}?alt=media`
  );
  const aheadMs = clockAheadMs(dlRes);
  if (dlRes.status === 404) {
    return null;
  }
  if (!dlRes.ok) throw new Error(`Drive download failed (${dlRes.status})`);
  const etag = dlRes.headers.get('etag');
  let rawRemote: unknown;
  try {
    rawRemote = await dlRes.json();
  } catch {
    throw new Error('Drive file contains invalid JSON');
  }
  const remoteSnapshot = readDriveSnapshot(rawRemote);
  readUploads(remoteSnapshot, rawRemote);
  onProgress?.({
    level: 'item',
    phase: 'Merging Action snapshot',
    currentItem: `${remoteSnapshot.items.filter(i => !i.deletedAt).length} tasks · ${remoteSnapshot.sessions.length} sessions`,
    message: `↓ Downloaded Action snapshot (${remoteSnapshot.items.filter(i => !i.deletedAt).length} tasks, ${remoteSnapshot.sessions.length} focus sessions)`,
  });
  return { etag, remoteSnapshot, aheadMs };
}

/**
 * The sync state to merge against. A replacement file has a different
 * history. Likewise an older snapshot restored beside a newer, clean
 * checkpoint must not roll Drive back.
 */
export function syncStateForMerge(
  syncState: PersistedSyncState,
  local: TesseraSnapshot,
  remoteSnapshot: TesseraSnapshot | null,
  knownId: string | null | undefined,
  existingFileId: string | null
): PersistedSyncState {
  let mergeState = syncState;
  if (syncState.baseSnapshot && remoteSnapshot) {
    if (knownId && existingFileId !== knownId) {
      mergeState = { ...syncState, baseSnapshot: null };
    } else if (syncState.localSeq === syncState.lastSyncedSeq) {
      const base = syncState.baseSnapshot;
      const localItems = new Map(local.items.map(item => [item.id, item]));
      const items = base.items.filter(item => {
        const saved = localItems.get(item.id);
        return !saved || saved.updatedAt >= item.updatedAt;
      });
      if (items.length !== base.items.length)
        mergeState = { ...syncState, baseSnapshot: { ...base, items } };
    }
    if (mergeState.baseSnapshot) {
      const base = baseBeforeOverwrite(
        mergeState.baseSnapshot,
        remoteSnapshot,
        existingFileId
      );
      mergeState = { ...mergeState, baseSnapshot: base };
    }
  }
  return mergeState;
}
