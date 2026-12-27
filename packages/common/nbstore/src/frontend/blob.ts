import { BehaviorSubject } from 'rxjs';

import type { BlobRecord, BlobSource, BlobStorage } from '../storage';
import { SingletonLocker } from '../storage/lock';
import type { BlobSync } from '../sync/blob';
import { whyNotSaved } from '../utils/why-not-saved';

export class BlobFrontend {
  // Since 'set' and 'get' operations may be called in rapid succession, we use a lock mechanism
  // to ensure that 'get' requests for the same blob are paused when a 'set' operation is in progress.
  private readonly lock = new SingletonLocker();

  /** Files that this device could not store yet. They wait in memory. */
  private readonly unsaved = new Map<string, BlobRecord>();
  private retryTimer?: ReturnType<typeof setTimeout>;

  /** The reason, while there are such files. */
  readonly saveError$ = new BehaviorSubject<string | null>(null);

  constructor(
    readonly storage: BlobStorage,
    private readonly sync: BlobSync,
    private readonly saveRetryMs = 10_000
  ) {}

  get state$() {
    return this.sync.state$;
  }

  blobState$(blobId: string) {
    return this.sync.blobState$(blobId);
  }

  async get(blobId: string) {
    await this.waitForConnected();
    await using lock = await this.lock.lock('blob', blobId);
    const unsaved = this.unsaved.get(blobId);
    if (unsaved) return unsaved;
    const local = await this.storage.get(blobId);
    if (local) {
      this.sync.restoreBlob(blobId).catch(() => {
        // recorded in the sync status, and the upload loop tries again
      });
      return local;
    }
    await lock[Symbol.asyncDispose]();

    await this.sync.downloadBlob(blobId).catch(() => {
      // ignore the error as it has already been recorded in the sync status
    });
    return await this.storage.get(blobId);
  }

  async set(blob: BlobRecord) {
    await this.waitForConnected();
    await using lock = await this.lock.lock('blob', blob.key);
    await this.save(blob);
    await lock[Symbol.asyncDispose]();

    // We don't wait for the upload to complete,
    // as the upload process runs asynchronously in the background
    this.sync.uploadBlob(blob, true /* force upload */).catch(() => {
      // ignore the error as it has already been recorded in the sync status
    });

    return;
  }

  private async save(blob: BlobRecord) {
    try {
      await this.storage.set(blob);
      this.unsaved.delete(blob.key);
    } catch (error) {
      console.error('failed to save a file, will retry', blob.key, error);
      this.unsaved.set(blob.key, blob);
      this.saveError$.next(whyNotSaved(error));
      this.retryTimer ??= setTimeout(() => {
        this.retryTimer = undefined;
        this.saveAgain().catch(console.error);
      }, this.saveRetryMs);
    }
  }

  private async saveAgain() {
    for (const blob of this.unsaved.values()) await this.save(blob);
    if (!this.unsaved.size) this.saveError$.next(null);
  }

  /**
   * Uploads a blob to the peer. Do nothing if the blob has already been uploaded.
   *
   * @returns Always resolves to true when successful
   *
   * @throws This method will throw an error if the blob is not found locally, if the upload is aborted, or if it fails due to storage limitations.
   */
  async upload(blobIdOrRecord: string | BlobRecord): Promise<boolean> {
    await this.waitForConnected();
    const blob =
      typeof blobIdOrRecord === 'string'
        ? (this.unsaved.get(blobIdOrRecord) ??
          (await this.storage.get(blobIdOrRecord)))
        : blobIdOrRecord;
    if (!blob) {
      throw new Error(`Blob ${blobIdOrRecord} not found`);
    }
    return this.sync.uploadBlob(blob, false);
  }

  registerSource(source: BlobSource) {
    return this.sync.registerSource(source);
  }

  unregisterSource(source: BlobSource) {
    return this.sync.unregisterSource(source);
  }

  /** Delete a blob for good on the remotes that sync this workspace. */
  deleteRemote(blobId: string) {
    return this.sync.deleteBlob(blobId);
  }

  fullDownload(peerId?: string, signal?: AbortSignal) {
    return this.sync.fullDownload(peerId, signal);
  }

  private waitForConnected(signal?: AbortSignal) {
    return this.storage.connection.waitForConnected(signal);
  }
}
