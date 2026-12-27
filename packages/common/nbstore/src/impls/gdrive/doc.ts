import { throttleTime } from 'rxjs';

import { share } from '../../connection';
import {
  type DocClock,
  type DocClocks,
  type DocLifecycle,
  type DocLifecycleResult,
  type DocRecord,
  type DocUpdate,
  type DownloadProgress,
  SnapshotDocStorageBase,
} from '../../storage';
import { hasMissingDependencies } from '../../utils/yjs-codec';
import { DocCompactor } from './compactor';
import { GDriveConnection } from './connection';
import {
  DOWNLOAD_CONCURRENCY,
  type DriveDocContext,
  MERGED_UPDATE_GRACE_MS,
} from './doc-context';
import { DriveDocDeletes } from './doc-deletes';
import { DocFileCache } from './doc-file-cache';
import {
  buildDocRecords,
  prefetchDocFiles,
  readMergedDoc,
  readSnapshotRecord,
  readUpdateRecords,
} from './doc-reads';
import {
  deleteMergedUpdates,
  uploadDocUpdate,
  writeDeviceSnapshot,
} from './doc-uploads';
import { watchRemoteChanges } from './doc-watch';
import type { DocFileEntry, GDriveSpace } from './space';
import { asDocError, mapLimit } from './util';

export interface GDriveDocStorageOptions {
  /** Workspace id. */
  readonly id: string;
  readonly pollIntervalMs?: number;
  readonly shareScope?: string;
}

const REMOTE_ORIGIN = 'gdrive:remote';

/**
 * Google Drive remote for a local workspace. Drive is a mailbox of Yjs update
 * files: any set of updates merges to the same doc on every device, so there
 * are no conflicts to resolve.
 *
 * File cache: doc-file-cache.ts. Reads and prefetch: doc-reads.ts. Uploads:
 * doc-uploads.ts. Tombstones and offline deletes: doc-deletes.ts.
 */
export class GDriveDocStorage extends SnapshotDocStorageBase<GDriveDocStorageOptions> {
  static readonly identifier = 'GDriveDocStorage';
  readonly hasCompleteDocIndex = true;

  readonly connection: GDriveConnection;
  private readonly files = new DocFileCache();
  private readonly ctx: DriveDocContext;
  private readonly deletes: DriveDocDeletes;
  private readonly recordFiles = new WeakMap<DocRecord, DocFileEntry>();
  private lastTs = 0;
  private offStatus: (() => void) | null = null;
  private offWatch: (() => void) | null = null;
  private readonly compactor = new DocCompactor(
    () => (this.connection.status === 'connected' ? this.space : null),
    docId => this.getDoc(docId),
    MERGED_UPDATE_GRACE_MS
  );

  constructor(options: GDriveDocStorageOptions) {
    super(options);
    const connection = share(new GDriveConnection(options));
    this.connection = connection;
    this.ctx = {
      connection,
      get space() {
        return connection.inner;
      },
      files: this.files,
      read: entry => this.read(entry),
      nextTs: docId => this.nextTs(docId),
    };
    this.deletes = new DriveDocDeletes(this.ctx);
    this.offStatus = this.connection.onStatusChanged(status => {
      if (status === 'connected') this.watch(this.connection.inner);
      else this.compactor.stop();
    });
    if (this.connection.status === 'connected') {
      this.watch(this.connection.inner);
    }
  }

  destroy() {
    this.offStatus?.();
    this.offStatus = null;
    this.offWatch?.();
    this.offWatch = null;
    this.compactor.stop();
    this.deletes.clearListeners();
    this.files.clear();
  }

  private get space() {
    return this.connection.inner;
  }

  /** Differs per Google account, and after the folder was deleted on Drive. */
  get remoteId() {
    return this.connection.maybeConnection?.folders?.workspace ?? null;
  }

  async refreshDocIndex(full = false) {
    await this.connection.waitForConnected(AbortSignal.timeout(30_000));
    await this.connection.pollNow(this.space, full);
  }

  subscribePollError(listener: (message: string | null) => void) {
    const sub = this.connection.pollError$.subscribe(listener);
    return () => sub.unsubscribe();
  }

  subscribeDownloadProgress(
    listener: (progress: DownloadProgress | undefined) => void
  ) {
    const sub = this.space.downloads.progress$
      .pipe(throttleTime(250, undefined, { leading: true, trailing: true }))
      .subscribe(listener);
    return () => sub.unsubscribe();
  }

  async getDeletedDocIds(): Promise<string[]> {
    return this.deletes.deletedDocIds();
  }

  subscribeRemoteDocDelete(listener: (docId: string) => void) {
    return this.deletes.subscribeRemote(listener);
  }

  private watch(space: GDriveSpace) {
    this.offWatch?.();
    this.compactor.start();
    this.deletes.flushPending().catch(error => {
      console.warn('Google Drive: failed to flush pending doc deletes', error);
    });
    this.offWatch = watchRemoteChanges(this.ctx, space, this.deletes, update =>
      this.emit('update', update, REMOTE_ORIGIN)
    );
  }

  /**
   * Timestamp for a new file of `docId`: later than this device's last one
   * AND than every file of the doc this device has seen (a Lamport clock).
   * Preserve this ordering for compaction and older clients. Sync checkpoints
   * use the server's modification time, including for unseen offline edits.
   */
  private nextTs(docId: string) {
    const seen = this.space.monotonicDocTimestamp(docId);
    this.lastTs = Math.max(Date.now(), this.lastTs + 1, seen + 1);
    return this.lastTs;
  }

  prefetchDocs(
    ids: string[],
    signal: AbortSignal,
    onReady?: (docId: string) => void
  ) {
    prefetchDocFiles(this.ctx, ids, signal, onReady);
  }

  private read(entry: DocFileEntry): Promise<Uint8Array | null> {
    // async: a throw while starting the download becomes a rejection.
    return this.files.read(entry, async () =>
      this.space.downloads.read(this.space.client, entry)
    );
  }

  protected override async getDocForDiff(
    docId: string
  ): Promise<DocRecord | null> {
    return readMergedDoc(this.ctx, docId, bins =>
      this.mergeUpdates(bins)
    ).catch(error => {
      throw asDocError(error, 'DOC_DOWNLOAD_FAILED');
    });
  }
  override async getDoc(docId: string): Promise<DocRecord | null> {
    await using _lock = this.isReadonly
      ? undefined
      : await this.lockDocForUpdate(docId);
    const space = this.space;
    if (space.isDocDeleted(docId)) return null;

    for (let attempt = 0; ; attempt++) {
      if (space.isDocDeleted(docId)) return null;
      const snapshotEntries = space.entriesForDoc(space.snapshots, docId);
      const updateEntries = space.entriesForDoc(space.updates, docId);
      if (!snapshotEntries.length && !updateEntries.length) return null;

      const allEntries = [...snapshotEntries, ...updateEntries];
      const allBins = await mapLimit(allEntries, DOWNLOAD_CONCURRENCY, e =>
        this.read(e)
      );
      if (allBins.some(bin => bin === null)) {
        // Another device compacted and deleted files mid-read; refresh before
        // building a snapshot so we never overwrite with a partial merge.
        if (attempt > 0) {
          throw new Error('Drive files changed while compacting a document');
        }
        await space.refresh(true);
        continue;
      }

      const { snapshot, updateRecords } = await buildDocRecords(
        docId,
        snapshotEntries,
        updateEntries,
        allBins as Uint8Array[],
        bins => this.mergeUpdates(bins),
        (record, entry) => this.recordFiles.set(record, entry)
      );
      if (updateEntries.length === 0) {
        return snapshot;
      }

      const { timestamp, bin, editor } = await this.squash(
        snapshot ? [snapshot, ...updateRecords] : updateRecords
      );
      const newSnapshot: DocRecord = {
        docId,
        bin,
        timestamp,
        editor,
      };
      // Keep the source files intact until every dependency is present.
      if (!this.isReadonly && !hasMissingDependencies(bin)) {
        await this.setDocSnapshot(newSnapshot);
        await this.markUpdatesMerged(docId, updateRecords);
      }
      return newSnapshot;
    }
  }

  override async pushDocUpdate(update: DocUpdate): Promise<DocClock> {
    return uploadDocUpdate(this.ctx, update);
  }

  override async getDocTimestamp(docId: string): Promise<DocClock | null> {
    const ts = this.space.docTimestamp(docId);
    return ts ? { docId, timestamp: new Date(ts) } : null;
  }

  override async getDocTimestamps(after?: Date): Promise<DocClocks> {
    return this.space.docClocks(after);
  }

  async applyDocLifecycle(
    docId: string,
    lifecycle: DocLifecycle
  ): Promise<DocLifecycleResult> {
    if (lifecycle !== 'delete') {
      throw new Error('Document lifecycle is unavailable');
    }
    return this.deletes.applyDelete(docId, () => this.lastTs);
  }

  override async deleteDoc(docId: string): Promise<void> {
    return this.deletes.deleteDoc(docId);
  }

  protected override async getDocSnapshot(
    docId: string
  ): Promise<DocRecord | null> {
    return readSnapshotRecord(this.ctx, docId, bins => this.mergeUpdates(bins));
  }

  protected override async setDocSnapshot(snapshot: DocRecord) {
    return writeDeviceSnapshot(this.ctx, snapshot);
  }

  protected override async getDocUpdates(docId: string): Promise<DocRecord[]> {
    return readUpdateRecords(this.ctx, docId, (record, entry) =>
      this.recordFiles.set(record, entry)
    );
  }

  protected override async markUpdatesMerged(
    _docId: string,
    updates: DocRecord[]
  ): Promise<number> {
    return deleteMergedUpdates(this.ctx, updates, record =>
      this.recordFiles.get(record)
    );
  }
}
