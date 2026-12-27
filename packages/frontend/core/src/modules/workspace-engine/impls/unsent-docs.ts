import {
  IndexedDBDocStorage,
  IndexedDBDocSyncStorage,
} from '@affine/nbstore/idb';
import { SqliteDocStorage, SqliteDocSyncStorage } from '@affine/nbstore/sqlite';

/**
 * Atlas: true when this device has edits of a workspace that never reached
 * Google Drive. In doubt, such as after a change of the account, also true.
 */
export async function hasUnsentDocs(workspaceId: string): Promise<boolean> {
  const native = BUILD_CONFIG.isElectron || BUILD_CONFIG.isAndroid;
  const opts = {
    id: workspaceId,
    flavour: 'local',
    type: 'workspace' as const,
  };
  const docs = new (native ? SqliteDocStorage : IndexedDBDocStorage)(opts);
  const sync = new (native ? SqliteDocSyncStorage : IndexedDBDocSyncStorage)(
    opts
  );
  docs.connection.connect();
  sync.connection.connect();
  try {
    // A database that cannot be opened must not hold up the caller for ever.
    const limit = AbortSignal.timeout(10_000);
    await Promise.all([
      docs.connection.waitForConnected(limit),
      sync.connection.waitForConnected(limit),
    ]);
    const sent = await sync.getPeerPushedClocks('gdrive');
    return Object.entries(await docs.getDocTimestamps()).some(
      ([docId, editedAt]) => !sent[docId] || sent[docId] < editedAt
    );
  } finally {
    docs.connection.disconnect();
    sync.connection.disconnect();
  }
}
