import { share } from '../../connection';
import {
  type BlobRecord,
  BlobStorageBase,
  type ListedBlobRecord,
  OverCapacityError,
} from '../../storage';
import { GDriveConnection } from './connection';
import { type DriveFile, driveQuote } from './drive-client';
import { DriveRequestError } from './drive-request';
import { blobAddedAt, type BlobFileEntry } from './space-entries';
import { applyBlobListing } from './space-listing';

export interface GDriveBlobStorageOptions {
  /** Workspace id. */
  readonly id: string;
  readonly pollIntervalMs?: number;
  readonly shareScope?: string;
}

/**
 * Blobs (images, attachments) as files named by their key. Keys are content
 * hashes, so a device never uploads the same blob twice. Two devices that
 * upload it at the same moment do leave two files with the same name; every
 * device reads the oldest (applyBlobListing) and delete removes them all.
 */
export class GDriveBlobStorage extends BlobStorageBase {
  static readonly identifier = 'GDriveBlobStorage';

  readonly isReadonly = false;
  readonly connection: GDriveConnection;
  private readonly inflightUploads = new Map<string, Promise<void>>();

  constructor(options: GDriveBlobStorageOptions) {
    super();
    this.connection = share(new GDriveConnection(options));
  }

  private get space() {
    return this.connection.inner;
  }

  /** Differs per Google account, and after the folder was deleted on Drive. */
  get remoteId() {
    return this.connection.maybeConnection?.folders?.workspace ?? null;
  }

  hasIndexedBlob(key: string) {
    return this.space.blobs.has(key);
  }

  addedAt(key: string) {
    return this.connection.maybeConnection?.blobs.get(key)?.addedAt;
  }

  planDownloads(missing: ListedBlobRecord[]) {
    this.space.downloads.plan(
      missing.flatMap(({ key }) => this.space.blobs.get(key) ?? [])
    );
  }

  /** Every file on Drive that holds `key`, straight from the server. */
  private listCopies(key: string, signal?: AbortSignal) {
    const { client } = this.space;
    const folder = this.space.getFolders().blobs;
    return client.list(
      `name = ${driveQuote(key)} and ${driveQuote(folder)} in parents and trashed = false`,
      signal
    );
  }

  override async get(
    key: string,
    signal?: AbortSignal
  ): Promise<BlobRecord | null> {
    let entry = this.space.blobs.get(key);
    if (!entry) {
      // Maybe uploaded by another device since the last poll.
      await this.connection.pollNow();
      entry = this.space.blobs.get(key);
    }
    if (!entry) return null;
    let data = await this.read(entry, signal);
    if (!data) {
      // The file is gone: another device deleted the blob, and may have
      // uploaded it again as a new file since our last full listing.
      const gone = entry.id;
      if (this.space.blobs.get(key)?.id === gone) this.space.blobs.delete(key);
      const copies = await this.listCopies(key, signal);
      applyBlobListing(
        this.space,
        copies.filter(file => file.id !== gone),
        null
      );
      entry = this.space.blobs.get(key);
      if (!entry) return null;
      data = await this.read(entry, signal);
    }
    if (!data) {
      this.space.blobs.delete(key);
      return null;
    }
    return { key, data, mime: entry.mime, createdAt: entry.createdAt };
  }

  private read(entry: BlobFileEntry, signal?: AbortSignal) {
    return this.space.downloads.read(this.space.client, entry, signal);
  }

  override async set(blob: BlobRecord, signal?: AbortSignal): Promise<void> {
    const existing = this.inflightUploads.get(blob.key);
    if (existing) return existing;
    const task = (async () => {
      let file;
      try {
        const indexed = this.space.blobs.get(blob.key);
        if (indexed) {
          // Another device may have deleted the file since the last listing.
          const copies = await this.listCopies(blob.key, signal);
          if (await this.markAdded(copies, signal)) return;
          if (this.space.blobs.get(blob.key) === indexed) {
            this.space.blobs.delete(blob.key);
          }
        }
        file = await this.space.client.upload(
          {
            name: blob.key,
            parentId: this.space.getFolders().blobs,
            mimeType: blob.mime || 'application/octet-stream',
          },
          blob.data,
          signal
        );
      } catch (error) {
        if (error instanceof DriveRequestError && error.storageFull) {
          throw new OverCapacityError();
        }
        return this.space.rethrowIfWorkspaceDeleted(error);
      }
      this.space.blobs.set(blob.key, {
        id: file.id,
        key: blob.key,
        mime: blob.mime,
        size: blob.data.byteLength,
        createdAt: new Date(file.createdTime ?? Date.now()),
        addedAt: blobAddedAt(file),
      });
    })().finally(() => {
      if (this.inflightUploads.get(blob.key) === task) {
        this.inflightUploads.delete(blob.key);
      }
    });
    this.inflightUploads.set(blob.key, task);
    return task;
  }

  /**
   * Note on the file that it was added again, see blobAddedAt. Returns false
   * when no copy is left because another device deleted it just now.
   */
  private async markAdded(copies: DriveFile[], signal?: AbortSignal) {
    const last = Math.max(...copies.map(file => blobAddedAt(file).getTime()));
    const added = String(Math.max(Date.now(), last + 1));
    for (const { id } of copies) {
      try {
        const file = await this.space.client.updateMetadata(
          id,
          { appProperties: { added } },
          signal
        );
        applyBlobListing(this.space, [file], null);
        return true;
      } catch (error) {
        if (!(error instanceof DriveRequestError && error.status === 404)) {
          throw error;
        }
      }
    }
    return false;
  }

  override async delete(
    key: string,
    permanently: boolean,
    signal?: AbortSignal,
    unlessAddedAfter?: Date
  ): Promise<void> {
    // Soft deletes are kept: the blob may still be referenced from history.
    if (!permanently) return;
    // An upload of the same blob still running here would bring it back.
    await this.inflightUploads.get(key)?.catch(() => undefined);
    const indexed = this.space.blobs.get(key);
    try {
      // The index knows one file per key; another device may have uploaded
      // its own copy. Any copy left behind would restore the blob.
      const copies = await this.listCopies(key, signal);
      if (
        unlessAddedAfter &&
        copies.some(file => blobAddedAt(file) > unlessAddedAfter)
      ) {
        this.space.blobs.delete(key);
        applyBlobListing(this.space, copies, null);
        return;
      }
      const ids = new Set(copies.map(file => file.id));
      if (indexed) ids.add(indexed.id);
      for (const id of ids) {
        await this.space.client.delete(id, signal);
        this.space.deletedBlobFiles.add(id);
      }
    } catch (error) {
      return this.space.rethrowIfWorkspaceDeleted(error);
    }
    this.space.blobs.delete(key);
  }

  override async release(): Promise<void> {}

  override async list(): Promise<ListedBlobRecord[]> {
    return [...this.space.blobs.values()].map(e => ({
      key: e.key,
      mime: e.mime,
      size: e.size,
      createdAt: e.createdAt,
    }));
  }
}
