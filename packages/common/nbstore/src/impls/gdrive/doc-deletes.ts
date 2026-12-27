import type { DocLifecycleResult } from '../../storage';
import type { DriveDocContext } from './doc-context';
import { cacheKey } from './doc-file-cache';
import type { DocFileEntry } from './space';

/**
 * Doc deletion on Drive: a `.ytomb` marker in the snapshots folder, then the
 * doc's files are removed. A delete made offline (or one Drive refused) is
 * queued and its tombstone uploaded on the next connect.
 */
export class DriveDocDeletes {
  private readonly pending = new Set<string>();
  private flushing = false;
  private readonly remoteListeners = new Set<(docId: string) => void>();

  constructor(private readonly ctx: DriveDocContext) {}

  deletedDocIds(): string[] {
    return [
      ...new Set([...this.ctx.space.deletedDocs.keys(), ...this.pending]),
    ];
  }

  subscribeRemote(listener: (docId: string) => void) {
    this.remoteListeners.add(listener);
    return () => this.remoteListeners.delete(listener);
  }

  notifyRemote(docId: string) {
    for (const listener of this.remoteListeners) {
      listener(docId);
    }
  }

  clearListeners() {
    this.remoteListeners.clear();
  }

  async flushPending() {
    const { connection } = this.ctx;
    if (this.flushing || this.pending.size === 0) {
      return;
    }
    if (connection.status !== 'connected') return;
    this.flushing = true;
    try {
      for (const docId of this.pending) {
        if (connection.status !== 'connected') break;
        try {
          await this.deleteDoc(docId);
          this.pending.delete(docId);
        } catch (error) {
          console.warn(
            'Google Drive: retry tombstone failed for doc',
            docId,
            error
          );
        }
      }
    } finally {
      this.flushing = false;
    }
  }

  async applyDelete(
    docId: string,
    lastTs: () => number
  ): Promise<DocLifecycleResult> {
    const { connection } = this.ctx;
    let pendingRemoteDelete = false;
    // Never block a local delete on Drive: offline or a Drive error queues the
    // tombstone locally for retry on reconnect (and lets main thread persist it).
    if (connection.status === 'connected') {
      try {
        await this.deleteDoc(docId);
        this.pending.delete(docId);
      } catch (error) {
        pendingRemoteDelete = true;
        this.pending.add(docId);
        this.ctx.space.deletedDocs.set(docId, {
          id: `pending:${docId}`,
          docId,
          ts: this.ctx.nextTs(docId),
          dev: this.ctx.space.deviceId,
          deleted: true,
        });
        console.warn('Google Drive: could not tombstone doc', docId, error);
      }
    } else {
      pendingRemoteDelete = true;
      this.pending.add(docId);
      const space = connection.maybeConnection;
      if (space && docId !== space.workspaceId) {
        space.deletedDocs.set(docId, {
          id: `pending:${docId}`,
          docId,
          ts: Math.max(Date.now(), space.monotonicDocTimestamp(docId) + 1),
          dev: space.deviceId,
          deleted: true,
        });
      }
    }
    return {
      timestamp: new Date(lastTs() || Date.now()),
      deletedDocIds: [docId],
      ...(pendingRemoteDelete ? { pendingRemoteDelete: true } : {}),
    };
  }

  async deleteDoc(docId: string): Promise<void> {
    const space = this.ctx.space;
    if (docId !== space.workspaceId) {
      const existingTomb = space.deletedDocs.get(docId);
      if (!existingTomb) {
        const ts = this.ctx.nextTs(docId);
        const appProperties = {
          doc: docId,
          ts: String(ts),
          dev: space.deviceId,
          del: '1',
        };
        let tombFile;
        try {
          tombFile = await space.client.upload(
            {
              name: `${docId}-${space.deviceId}.ytomb`,
              parentId: space.getFolders().snapshots,
              appProperties,
            },
            new Uint8Array()
          );
        } catch (error) {
          return space.rethrowIfWorkspaceDeleted(error);
        }
        const tombEntry: DocFileEntry = {
          id: tombFile.id,
          docId,
          ts,
          dev: space.deviceId,
          deleted: true,
        };
        space.deletedDocs.set(docId, tombEntry);
        space.snapshots.set(tombFile.id, tombEntry);
      }
    }
    for (const index of [space.updates, space.snapshots]) {
      for (const entry of space.rawEntriesForDoc(index, docId)) {
        if (entry.deleted) continue;
        await space.client.delete(entry.id);
        index.delete(entry.id);
        this.ctx.files.delete(cacheKey(entry));
      }
    }
    this.ctx.connection.markWriteSucceeded();
  }
}
