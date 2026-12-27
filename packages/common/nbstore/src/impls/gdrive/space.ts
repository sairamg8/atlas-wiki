import { GDRIVE_FOLDER_MIME } from './api';
import { DriveDownloads } from './download-progress';
import {
  type DriveClient,
  driveQuote,
  DriveRequestError,
} from './drive-client';
import {
  type BlobFileEntry,
  type DocFileEntry,
  DocFileIndex,
  FULL_REFRESH_EVERY,
  POLL_OVERLAP_MS,
  RESOLVE_FOLDERS_EVERY_MS,
  type SpaceChange,
  type SpaceFolders,
} from './space-entries';
import {
  applyBlobListing,
  type ListingArgs,
  mergeListing,
  resolveSpaceFolders,
} from './space-listing';
import { mapLimit } from './util';
import {
  isWorkspaceFolderDeleted,
  WorkspaceDeletedOnDriveError,
} from './workspaces';

export {
  type BlobFileEntry,
  type DocFileEntry,
  type SpaceChange,
  type SpaceFolders,
  toDocEntry,
} from './space-entries';

export class GDriveSpace {
  readonly downloads = new DriveDownloads();
  readonly updates = new DocFileIndex();
  readonly snapshots = new DocFileIndex();
  readonly blobs = new Map<string, BlobFileEntry>();
  /** Blob files deleted here; a listing already under way may still show them. */
  readonly deletedBlobFiles = new Set<string>();
  readonly deletedDocs = new Map<string, DocFileEntry>();
  private readonly notifiedDeletedDocs = new Set<string>();
  private readonly listeners = new Set<
    (change: SpaceChange) => void | Promise<void>
  >();
  private readonly docDeleteListeners = new Set<
    (docId: string) => void | Promise<void>
  >();
  folders: Readonly<SpaceFolders> | null = null;
  private deletedOnDrive = false;
  private lastPollAt = 0;
  private lastResolveFoldersAt = 0;
  private forceFullRefresh = false;
  /**
   * Latest Drive `modifiedTime` seen (server clock). Incremental polls ask
   * for files modified after it minus POLL_OVERLAP_MS, so a device clock that
   * runs ahead of Google's cannot hide new files until the next full listing.
   */
  private watermark = 0;
  private pollCount = 0;

  constructor(
    readonly client: DriveClient,
    readonly workspaceId: string,
    readonly deviceId: string
  ) {}

  get ready() {
    return this.folders !== null && !this.deletedOnDrive;
  }

  get isDeletedOnDrive() {
    return this.deletedOnDrive;
  }

  getFolders(): SpaceFolders {
    if (this.deletedOnDrive) {
      throw new WorkspaceDeletedOnDriveError(this.workspaceId);
    }
    if (!this.folders) throw new Error('Google Drive space is not connected.');
    return this.folders;
  }

  onChange(cb: (change: SpaceChange) => void | Promise<void>) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onDocDeleted(cb: (docId: string) => void | Promise<void>) {
    this.docDeleteListeners.add(cb);
    return () => this.docDeleteListeners.delete(cb);
  }

  isDocDeleted(docId: string): boolean {
    if (docId === this.workspaceId) return false;
    return this.deletedDocs.has(docId);
  }

  requestFullRefresh() {
    this.forceFullRefresh = true;
  }

  /**
   * Check whether a 404 write failure happened because another device deleted
   * this workspace on Google Drive; if so, mark the space deleted and throw
   * `WorkspaceDeletedOnDriveError` (`SPACE_ACCESS_DENIED`).
   */
  async rethrowIfWorkspaceDeleted(error: unknown): Promise<never> {
    if (this.deletedOnDrive) {
      throw new WorkspaceDeletedOnDriveError(this.workspaceId);
    }
    if (
      this.folders &&
      error instanceof DriveRequestError &&
      error.status === 404
    ) {
      const wsFolders = await this.client
        .list(
          `name = ${driveQuote(this.workspaceId)} and mimeType = '${GDRIVE_FOLDER_MIME}' and ${driveQuote(this.folders.root)} in parents and trashed = false`
        )
        .catch(() => []);
      if (wsFolders.some(isWorkspaceFolderDeleted)) {
        this.deletedOnDrive = true;
        throw new WorkspaceDeletedOnDriveError(this.workspaceId);
      }
    }
    throw error;
  }

  /** Find or create the folder tree, then load the full index. */
  async open(signal?: AbortSignal) {
    this.folders = await this.resolveFolders();
    this.lastResolveFoldersAt = Date.now();
    await this.refresh(true, signal);
  }

  /**
   * Find or create the folder tree (see resolveSpaceFolders in
   * space-listing.ts); a deletion tombstone marks this space deleted.
   */
  private async resolveFolders(): Promise<SpaceFolders> {
    if (this.deletedOnDrive) {
      throw new WorkspaceDeletedOnDriveError(this.workspaceId);
    }
    return resolveSpaceFolders(this.client, this.workspaceId, () => {
      this.deletedOnDrive = true;
    });
  }

  /**
   * Re-read the folders. Incremental by default (files modified since the last
   * poll); every FULL_REFRESH_EVERY polls, or when `full`, a full listing that
   * also forgets files deleted by other devices.
   */
  async refresh(full = false, signal?: AbortSignal) {
    if (this.deletedOnDrive) {
      throw new WorkspaceDeletedOnDriveError(this.workspaceId);
    }
    const doFull =
      full ||
      this.forceFullRefresh ||
      this.watermark === 0 ||
      this.pollCount % FULL_REFRESH_EVERY === 0;
    this.forceFullRefresh = false;
    const now = Date.now();
    if (
      doFull &&
      this.lastPollAt !== 0 &&
      (full || now - this.lastResolveFoldersAt >= RESOLVE_FOLDERS_EVERY_MS)
    ) {
      // Another device may have merged a duplicate folder or tombstoned the workspace.
      this.folders = await this.resolveFolders();
      this.lastResolveFoldersAt = now;
    }
    const folders = this.getFolders();
    this.pollCount++;
    const startedAt = Date.now();
    const since = new Date(this.watermark - POLL_OVERLAP_MS).toISOString();
    const filter = doFull ? '' : ` and modifiedTime > '${since}'`;
    const q = (folder: string) =>
      `${driveQuote(folder)} in parents and trashed = false${filter}`;
    const blobsBeforeList = doFull
      ? new Set(Array.from(this.blobs.values(), blob => blob.id))
      : null;
    const [updateFiles, snapshotFiles, blobFiles] = await Promise.all([
      this.client.list(q(folders.updates), signal),
      this.client.list(q(folders.snapshots), signal),
      this.client.list(q(folders.blobs), signal),
    ]);
    const isFirst = this.lastPollAt === 0;
    // Process snapshots first so any doc tombstones suppress stale update deliveries.
    const snapshotDeliveries = this.merge(
      this.snapshots,
      snapshotFiles,
      doFull,
      isFirst,
      'snapshot'
    );
    const updateDeliveries = this.merge(
      this.updates,
      updateFiles,
      doFull,
      isFirst,
      'update'
    );
    const deliveries = [...snapshotDeliveries, ...updateDeliveries];
    // A successful listing alone does not mean the peer has the bytes.
    // Keep the old watermark until every changed file has been delivered.
    // On resume hundreds of changes can arrive in one poll. Bound downloads
    // like the initial prefetch, but let every delivery settle so failed
    // entries are rolled back and can be retried.
    const errors: unknown[] = [];
    await mapLimit(deliveries, 4, async deliver => {
      try {
        await deliver();
      } catch (error) {
        errors.push(error);
      }
    });
    // Attachments do not depend on the notes: one bad note must not hide them.
    applyBlobListing(this, blobFiles, blobsBeforeList);
    if (errors.length) throw errors[0];
    for (const file of [...updateFiles, ...snapshotFiles, ...blobFiles]) {
      const t = Date.parse(file.modifiedTime ?? '');
      if (Number.isFinite(t) && t > this.watermark) this.watermark = t;
    }
    this.lastPollAt = startedAt;
  }

  /** Fold one folder listing into an index (mergeListing in space-listing.ts). */
  private merge(...args: ListingArgs) {
    return mergeListing(
      {
        workspaceId: this.workspaceId,
        deviceId: this.deviceId,
        deletedDocs: this.deletedDocs,
        notifiedDeletedDocs: this.notifiedDeletedDocs,
        listeners: this.listeners,
        docDeleteListeners: this.docDeleteListeners,
        isDocDeleted: docId => this.isDocDeleted(docId),
      },
      ...args
    );
  }

  entriesForDoc(index: DocFileIndex, docId: string) {
    if (this.isDocDeleted(docId)) return [];
    return [...index.forDoc(docId)]
      .filter(e => !e.deleted)
      .sort((a, b) => a.ts - b.ts);
  }

  /** Raw entries including tombstones (used when deleting all files for a doc). */
  rawEntriesForDoc(index: DocFileIndex, docId: string) {
    return [...index.forDoc(docId)].sort((a, b) => a.ts - b.ts);
  }

  docTimestamp(docId: string) {
    let ts = this.deletedDocs.get(docId)?.ts ?? 0;
    for (const index of [this.updates, this.snapshots]) {
      for (const entry of index.forDoc(docId)) {
        if (!entry.deleted) ts = Math.max(ts, entry.modifiedMs ?? entry.ts);
      }
    }
    return this.isDocDeleted(docId) ? 0 : ts;
  }

  /** Latest monotonic timestamp seen for a doc, including tombstones. */
  monotonicDocTimestamp(docId: string) {
    let ts = this.deletedDocs.get(docId)?.ts ?? 0;
    for (const index of [this.updates, this.snapshots]) {
      for (const entry of index.forDoc(docId)) ts = Math.max(ts, entry.ts);
    }
    return ts;
  }

  /** Compare server modification times for synchronization. A device writing
   * offline cannot advance its logical clock past edits it hasn't seen. */
  docClocks(after?: Date): Record<string, Date> {
    const clocks: Record<string, number> = {};
    for (const index of [this.updates, this.snapshots]) {
      for (const e of index.values()) {
        if (e.deleted || this.isDocDeleted(e.docId)) continue;
        const modified = e.modifiedMs ?? e.ts;
        if ((clocks[e.docId] ?? 0) < modified) clocks[e.docId] = modified;
      }
    }
    const out: Record<string, Date> = {};
    for (const [docId, ts] of Object.entries(clocks)) {
      if (!after || ts > after.getTime()) out[docId] = new Date(ts);
    }
    return out;
  }
}
