import { filter, Observable, ReplaySubject, share, Subject } from 'rxjs';

import type { BlobRecord, BlobSource, BlobStorage } from '../../storage';
import {
  isSourceScopedBlobStorage,
  OverCapacityError,
  OverSizeError,
} from '../../storage';
import type { ListedBlobRecord } from '../../storage/blob';
import type { BlobSyncStorage } from '../../storage/blob-sync';
import { MANUALLY_STOP, throwIfAborted } from '../../utils/throw-if-aborted';
import { isDiskFull, whyNotSaved } from '../../utils/why-not-saved';

export interface BlobSyncPeerState {
  uploading: number;
  downloading: number;
  error: number;
  overCapacity: boolean;
}

export interface BlobSyncPeerBlobState {
  needUpload: boolean;
  needDownload: boolean;
  uploading: boolean;
  downloading: boolean;
  overSize: boolean;
  errorMessage?: string | null;
}

const UPLOAD_LOOP_DELAY = 15_000;
const FULL_REMOTE_MAX_DELAY = 5 * 60_000;
const FULL_DISK_DELAY = 5 * 60_000;
const MAX_MISSED = 3;

/** Under this peer: when the user last added a file on this device. */
export const ADDED_HERE = 'added';
/** Under this peer: when the user deleted a file for good while signed out. */
export const DELETED_HERE = 'deleted';

/** The browser, the desktop app and Android say it in their own words. */
const NO_NETWORK =
  /has not been established|failed to fetch|^no connection|^could not (reach|look up)/i;

/** What people read on a file that did not arrive. */
function inWords(error: unknown) {
  const message = whyNotSaved(error);
  return NO_NETWORK.test(message)
    ? 'No connection to Google Drive. The file comes once there is one.'
    : message;
}

export class BlobSyncPeer {
  private readonly status = new BlobSyncPeerStatus();

  get peerState$() {
    return this.status.peerState$;
  }

  blobPeerState$(blobId: string) {
    return this.status.blobPeerState$(blobId);
  }

  constructor(
    readonly peerId: string,
    readonly local: BlobStorage,
    readonly remote: BlobStorage,
    readonly blobSync: BlobSyncStorage
  ) {}

  async registerSource(source: BlobSource, signal?: AbortSignal) {
    if (isSourceScopedBlobStorage(this.remote)) {
      const statusId = this.sourceStatusId(source);
      try {
        await this.remote.registerSource(source, signal);
        this.status.blobErrorFree(statusId);
      } catch (error) {
        this.status.blobError(
          statusId,
          error instanceof Error ? error.message : String(error)
        );
        throw error;
      }
    }
  }

  async unregisterSource(source: BlobSource) {
    if (isSourceScopedBlobStorage(this.remote)) {
      const statusId = this.sourceStatusId(source);
      try {
        await this.remote.unregisterSource(source);
        this.status.blobErrorFree(statusId);
      } catch (error) {
        this.status.blobError(
          statusId,
          error instanceof Error ? error.message : String(error)
        );
        throw error;
      }
    }
  }

  /** Files known to be on the remote copy `knownFor`; saves metadata reads. */
  private readonly knownUploaded = new Set<string>();
  private knownFor: string | null = null;

  /**
   * Upload marks belong to one remote copy: another Google account, or a new
   * folder on Drive, starts without them. Null while the copy is not known yet.
   */
  private get metadataPeer() {
    const { remoteId } = this.remote;
    if (remoteId === undefined) return this.peerId;
    return remoteId && `${this.peerId}:${remoteId}`;
  }

  private async isMarkedUploaded(blobId: string) {
    const peer = this.metadataPeer;
    if (!peer) return false;
    if (this.knownFor !== peer) {
      this.knownUploaded.clear();
      this.knownFor = peer;
    }
    if (this.knownUploaded.has(blobId)) return true;
    const uploadedAt = await this.blobSync.getBlobUploadedAt(peer, blobId);
    // Added again since, maybe offline: the remote may have lost it meanwhile.
    const addedAt = uploadedAt && (await this.addedHereAt(blobId));
    const marked = !!uploadedAt && !(addedAt && addedAt > uploadedAt);
    if (marked && this.knownFor === peer) this.knownUploaded.add(blobId);
    return marked;
  }

  /** Null for a file that still has to go up. */
  private async uploadMark(blobId: string) {
    if (await this.isMarkedUploaded(blobId)) return true;
    // Without a mark this device would upload the file again after another
    // device deleted it for good. A file added here goes to the remote first:
    // the index may be older than such a delete.
    if (
      !this.remote.hasIndexedBlob?.(blobId) ||
      (await this.addedHereAt(blobId))
    ) {
      return null;
    }
    await this.markUploaded(blobId);
    return true;
  }

  private addedHereAt(blobId: string) {
    return this.blobSync.getBlobUploadedAt(ADDED_HERE, blobId);
  }

  private async markUploaded(blobId: string, uploaded = true) {
    const peer = this.metadataPeer;
    if (!uploaded) this.knownUploaded.delete(blobId);
    if (!peer) return;
    await this.blobSync.setBlobUploadedAt(
      peer,
      blobId,
      uploaded ? new Date() : null
    );
  }

  /** Files deleted here for good that may still be on the remote. */
  private readonly deletedPeer = this.peerId + ':deleted';

  /**
   * Delete a file on the remote for good. If that fails now, for example
   * offline, the next download pass deletes it instead of bringing it back,
   * unless another device added the file again meanwhile.
   */
  async deleteBlob(blobId: string, signal?: AbortSignal) {
    if (this.remote.isReadonly) return;
    const known = this.remote.addedAt?.(blobId) ?? new Date();
    await this.blobSync.setBlobUploadedAt(this.deletedPeer, blobId, known);
    try {
      await this.finishDelete(blobId, known, signal);
    } catch (error) {
      console.warn('Blob stays on the remote for now', blobId, error);
    }
  }

  private async pendingDelete(blobId: string) {
    return (
      (await this.blobSync.getBlobUploadedAt(this.deletedPeer, blobId)) ??
      (await this.blobSync.getBlobUploadedAt(DELETED_HERE, blobId))
    );
  }

  private async forgetDelete(blobId: string) {
    await this.blobSync.setBlobUploadedAt(this.deletedPeer, blobId, null);
    await this.blobSync.setBlobUploadedAt(DELETED_HERE, blobId, null);
  }

  /** `known`: when the file was last added, as far as the deleter knew. */
  private async finishDelete(
    blobId: string,
    known: Date,
    signal?: AbortSignal
  ) {
    await this.remote.delete(blobId, true, signal, known);
    await this.forgetDelete(blobId);
    this.status.blobStateClear(blobId);
  }

  private sourceStatusId(source: BlobSource) {
    return `source:${source.type}:${source.workspaceId}:${source.docId}:${source.type === 'history' ? source.timestampMs : ''}`;
  }

  private readonly downloadingPromise = new Map<string, Promise<boolean>>();

  /**
   * Downloads a blob from the peer with exponential backoff retry logic
   * @param blobId - The ID of the blob to download
   * @param signal - Optional AbortSignal to cancel the download
   * @returns true if the blob is downloaded successfully, false if the blob is not found after retries
   *
   * @throws This method will throw an error if the download operation fails due to network issues or is aborted
   */
  downloadBlob(
    blobId: string,
    signal?: AbortSignal,
    source?: BlobSource
  ): Promise<boolean> {
    const downloadId = source
      ? `${blobId}\0${source.type}\0${source.workspaceId}\0${source.docId}\0${source.type === 'history' ? source.timestampMs : ''}`
      : blobId;
    // if the blob is already downloading, return the existing promise
    const existing = this.downloadingPromise.get(downloadId);
    if (existing) {
      return existing;
    }

    const backoffRetry = {
      delay: 1000,
      maxDelay: 10000,
      count: this.remote.isReadonly ? 1 : 5, // readonly remote storage will not retry
    };

    const promise = (async () => {
      this.status.markBlobToDownload(blobId);
      this.status.blobDownloading(blobId);

      for (let attempt = 0; attempt < backoffRetry.count; attempt++) {
        throwIfAborted(signal);
        const data = await this.remote.get(blobId, signal, source);
        throwIfAborted(signal);
        if (data) {
          await this.local.set(data, signal);
          await this.markUploaded(blobId);
          this.status.blobDownloadSuccess(blobId);
          return true;
        }
        if (attempt + 1 < backoffRetry.count) {
          const waitTime = Math.min(
            2 ** attempt * backoffRetry.delay,
            backoffRetry.maxDelay
          );
          await waitForRetry(waitTime, signal);
        }
      }
      return false;
    })()
      .catch(error => {
        if (error === MANUALLY_STOP) {
          throw error;
        }
        this.status.blobError(blobId, inWords(error));
        throw error;
      })
      .finally(() => {
        this.status.blobDownloadFinish(blobId);
        this.downloadingPromise.delete(downloadId);
      });

    this.downloadingPromise.set(downloadId, promise);
    return promise;
  }

  uploadingPromise = new Map<string, Promise<true>>();

  /**
   * Upload a blob to the peer
   * @param blob - The blob to upload
   * @param force - Whether to force upload the blob, even if it has already been uploaded
   * @param signal - The abort signal
   * @returns The promise should always resolve to true when the upload is complete.
   *
   * @throws This method will throw an error if the upload is aborted or fails due to storage limitations.
   */
  async uploadBlob(
    blob: BlobRecord,
    force = false,
    signal?: AbortSignal
  ): Promise<true> {
    if (this.remote.isReadonly) {
      return true;
    }

    // if the blob has been uploaded, skip the upload
    if (!force && (await this.isMarkedUploaded(blob.key))) {
      return true;
    }

    const existing = this.uploadingPromise.get(blob.key);
    if (existing) {
      return existing;
    }

    const promise = (async () => {
      this.status.markBlobToUpload(blob.key);
      // mark the blob as uploading
      this.status.blobUploading(blob.key);
      await this.markUploaded(blob.key, false);
      if (force) {
        await this.blobSync.setBlobUploadedAt(ADDED_HERE, blob.key, new Date());
      }
      // Added again: an older delete must not remove it later.
      await this.forgetDelete(blob.key);
      try {
        throwIfAborted(signal);
        await this.remote.set(blob, signal);
        await this.markUploaded(blob.key);

        this.status.blobUploadSuccess(blob.key);

        // free the remote storage over capacity flag
        this.status.remoteOverCapacityFree();
        return true;
      } catch (err) {
        if (err === MANUALLY_STOP) {
          throw err;
        }
        if (err instanceof OverCapacityError) {
          // mark the remote storage as over capacity, this will stop the upload loop
          this.status.remoteOverCapacity();
          this.status.blobError(blob.key, 'Remote storage over capacity');
        } else if (err instanceof OverSizeError) {
          this.status.blobOverSizeWithError(blob.key, err.message);
        } else {
          this.status.blobError(
            blob.key,
            err instanceof Error ? err.message : String(err)
          );
          if (NO_NETWORK.test(whyNotSaved(err))) this.forgetFailure(blob.key);
        }
        throw err;
      } finally {
        this.status.blobUploadFinish(blob.key);
      }
    })().finally(() => {
      this.uploadingPromise.delete(blob.key);
    }) as Promise<true>;

    this.uploadingPromise.set(blob.key, promise);
    return promise;
  }

  /**
   * From 0.27.6 on AFFiNE waits up to five minutes before it tries a failed
   * upload again. Without a network that is not the fault of the file: it has
   * to go up as soon as there is one. Does nothing with an older AFFiNE.
   */
  private forgetFailure(blobId: string) {
    const { uploadFailures } = this as unknown as {
      uploadFailures?: Map<string, unknown>;
    };
    uploadFailures?.delete(blobId);
  }

  /**
   * For a file that a doc shows. The remote may have lost it, for example
   * because it was deleted by hand on Drive: then it goes up once more, or a
   * new device would never see it.
   */
  async restoreBlob(blobId: string, signal?: AbortSignal) {
    if (this.remote.isReadonly || !this.remote.hasIndexedBlob) return;
    await this.remote.connection.waitForConnected(signal);
    if (this.remote.hasIndexedBlob(blobId)) return;
    if (!(await this.isMarkedUploaded(blobId))) return;
    if (await this.pendingDelete(blobId)) return;
    const blob = await this.local.get(blobId);
    // The upload may have finished meanwhile.
    if (blob && !this.remote.hasIndexedBlob(blobId)) {
      await this.uploadBlob(blob, true, signal);
    }
  }

  async fullUploadLoop(signal?: AbortSignal) {
    let delay = UPLOAD_LOOP_DELAY;
    while (true) {
      try {
        await this.fullUpload(signal);
        this.fetchNew(signal);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        // should never reach here
        console.warn('Blob full upload error, retry in 15s', err);
      }
      // Atlas: longer while the remote is full.
      delay = this.status.overCapacity
        ? Math.min(delay * 2, FULL_REMOTE_MAX_DELAY)
        : UPLOAD_LOOP_DELAY;
      if (delay > UPLOAD_LOOP_DELAY) {
        await waitForRetry(delay - UPLOAD_LOOP_DELAY, signal);
      }
      // wait for 15s before next loop
      await waitForRetry(15000, signal);
      if (signal?.aborted) {
        await this.fetching;
        return;
      }
    }
  }

  private fetching: Promise<void> | null = null;
  /** Passes that could not get a file, so that a damaged one is left alone. */
  private readonly missed = new Map<string, number>();
  /** With a full disk the same file would come down for nothing each time. */
  private fetchAgainAt = 0;

  /**
   * Files that other devices added, and deletes that wait for the remote. Docs
   * arrive at once, and without a network it is too late to ask for a file.
   */
  private fetchNew(signal?: AbortSignal) {
    // Only an indexed remote lists its files without a request.
    if (this.fetching || !this.remote.hasIndexedBlob) return;
    if (Date.now() < this.fetchAgainAt) return;
    this.fetching = this.downloadMissing(signal)
      .catch(error => {
        if (!signal?.aborted) console.warn('Blob download pass failed', error);
      })
      .finally(() => {
        this.fetching = null;
      });
  }

  private async fullUpload(signal?: AbortSignal) {
    if (this.remote.isReadonly) {
      return;
    }

    await this.local.connection.waitForConnected(signal);
    await this.remote.connection.waitForConnected(signal);

    const localList = await this.local.list(signal);
    // After a refusal, start with the file that is most likely to fit.
    const wasFull = this.status.overCapacity;
    if (wasFull) localList.sort((a, b) => a.size - b.size);

    const needUpload: string[] = [];
    for (const blob of localList) {
      throwIfAborted(signal);
      const uploadedAt = await this.uploadMark(blob.key);
      if (uploadedAt === null) {
        needUpload.push(blob.key);
      } else {
        // if the blob has uploaded, we clear its states flags here.
        // this ensures that the sync status seen by the user is clean.
        this.status.blobStateClear(blob.key);
      }
    }

    if (needUpload.length === 0) {
      this.status.remoteOverCapacityFree();
      return;
    }

    // mark all blobs as will upload
    for (const blobKey of needUpload) {
      this.status.markBlobToUpload(blobKey);
      this.status.blobWillUpload(blobKey);
    }

    try {
      for (const blobKey of needUpload) {
        if (this.status.overSize.has(blobKey)) {
          continue;
        }
        const data = await this.local.get(blobKey);
        throwIfAborted(signal);
        if (data) {
          try {
            await this.uploadBlob(data, false, signal);
          } catch (err) {
            if (err === MANUALLY_STOP) {
              throw err;
            }
            if (wasFull && err instanceof OverCapacityError) break;
          }
        }
      }
    } finally {
      // remove all will upload flags
      for (const blobKey of needUpload) {
        this.status.blobWillUploadFinish(blobKey);
      }
    }
  }

  async fullDownload(signal?: AbortSignal) {
    await this.local.connection.waitForConnected(signal);
    await this.remote.connection.waitForConnected(signal);

    if (isSourceScopedBlobStorage(this.remote)) {
      const localKeys = new Set(
        (await this.local.list(signal)).map(blob => blob.key)
      );
      for await (const entry of this.remote.readableSources(signal)) {
        await this.downloadMissingBlob(
          entry.key,
          localKeys,
          signal,
          entry.source
        );
      }
    } else {
      this.missed.clear();
      await this.downloadMissing(signal);
    }
  }

  private async downloadMissing(signal?: AbortSignal) {
    const localKeys = new Set(
      (await this.local.list(signal)).map(blob => blob.key)
    );
    const missing: ListedBlobRecord[] = [];
    for (const entry of await this.remote.list(signal)) {
      if (localKeys.has(entry.key)) continue;
      if ((this.missed.get(entry.key) ?? 0) >= MAX_MISSED) continue;
      const pending = await this.pendingDelete(entry.key);
      if (pending) {
        try {
          await this.finishDelete(entry.key, pending, signal);
        } catch (error) {
          this.status.blobError(
            entry.key,
            error instanceof Error ? error.message : String(error)
          );
          continue;
        }
        if (!this.remote.hasIndexedBlob?.(entry.key)) continue;
      }
      missing.push(entry);
    }
    this.remote.planDownloads?.(missing);
    for (const { key } of missing) {
      const error = await this.downloadMissingBlob(key, localKeys, signal);
      if (isDiskFull(error)) this.fetchAgainAt = Date.now() + FULL_DISK_DELAY;
      // Without an answer of the remote the other files would fail as well.
      if (error && !(error as { status?: number }).status) return;
      if (!localKeys.has(key)) {
        this.missed.set(key, (this.missed.get(key) ?? 0) + 1);
      }
    }
  }

  private async downloadMissingBlob(
    blobKey: string,
    localKeys: Set<string>,
    signal?: AbortSignal,
    source?: BlobSource
  ): Promise<unknown> {
    if (localKeys.has(blobKey)) return;
    this.status.markBlobToDownload(blobKey);
    this.status.blobWillDownload(blobKey);
    try {
      throwIfAborted(signal);
      try {
        if (await this.downloadBlob(blobKey, signal, source)) {
          localKeys.add(blobKey);
        }
      } catch (err) {
        if (err === MANUALLY_STOP) {
          throw err;
        }
        // it has already been recorded in the sync status
        return err;
      }
    } finally {
      this.status.blobWillDownloadFinish(blobKey);
    }
    return;
  }

  async markBlobUploaded(blobKey: string): Promise<void> {
    await this.markUploaded(blobKey);
  }
}

function waitForRetry(delay: number, signal?: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, delay);
    if (signal?.aborted) finish();
    else signal?.addEventListener('abort', finish, { once: true });
  });
}

class BlobSyncPeerStatus {
  overCapacity = false;

  // blobs that need to be uploaded or downloaded
  toUpload = new Set<string>();
  toDownload = new Set<string>();

  willUpload = new Set<string>();
  uploading = new Set<string>();
  downloading = new Set<string>();
  willDownload = new Set<string>();
  error = new Map<string, string>();
  overSize = new Set<string>();

  peerState$ = new Observable<BlobSyncPeerState>(subscribe => {
    const next = () => {
      subscribe.next({
        uploading: this.willUpload.union(this.uploading).size,
        downloading: this.willDownload.union(this.downloading).size,
        error: this.error.size,
        overCapacity: this.overCapacity,
      });
    };
    next();
    const dispose = this.statusUpdatedSubject$.subscribe(() => {
      next();
    });
    return () => {
      dispose.unsubscribe();
    };
  }).pipe(
    share({
      connector: () => new ReplaySubject(1),
    })
  );

  blobPeerState$(blobId: string) {
    return new Observable<BlobSyncPeerBlobState>(subscribe => {
      const next = () => {
        subscribe.next({
          needUpload: this.toUpload.has(blobId),
          needDownload: this.toDownload.has(blobId),
          uploading: this.willUpload.has(blobId) || this.uploading.has(blobId),
          downloading:
            this.willDownload.has(blobId) || this.downloading.has(blobId),
          errorMessage: this.error.get(blobId) ?? null,
          overSize: this.overSize.has(blobId),
        });
      };
      next();
      const dispose = this.statusUpdatedSubject$
        .pipe(
          filter(
            updatedBlobId => updatedBlobId === blobId || updatedBlobId === true
          )
        )
        .subscribe(() => next());
      return () => {
        dispose.unsubscribe();
      };
    }).pipe(
      share({
        connector: () => new ReplaySubject(1),
      })
    );
  }

  private readonly statusUpdatedSubject$ = new Subject<string | true>();

  markBlobToUpload(blobId: string) {
    if (!this.toUpload.has(blobId)) {
      this.toUpload.add(blobId);
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  markBlobToDownload(blobId: string) {
    if (!this.toDownload.has(blobId)) {
      this.toDownload.add(blobId);
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobUploading(blobId: string) {
    if (!this.uploading.has(blobId)) {
      this.uploading.add(blobId);
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobUploadSuccess(blobId: string) {
    this.blobUploadFinish(blobId);
    this.blobErrorFree(blobId);
    const deleted = this.toUpload.delete(blobId);
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobUploadFinish(blobId: string) {
    let deleted = false;
    deleted = this.uploading.delete(blobId) || deleted;
    deleted = this.willUpload.delete(blobId) || deleted;
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobWillUpload(blobId: string) {
    if (!this.willUpload.has(blobId)) {
      this.willUpload.add(blobId);
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobWillUploadFinish(blobId: string) {
    const deleted = this.willUpload.delete(blobId);
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobDownloading(blobId: string) {
    if (!this.downloading.has(blobId)) {
      this.downloading.add(blobId);
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobDownloadSuccess(blobId: string) {
    this.blobDownloadFinish(blobId);
    this.blobErrorFree(blobId);
    const deleted = this.toDownload.delete(blobId);
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobDownloadFinish(blobId: string) {
    let deleted = false;
    deleted = this.willDownload.delete(blobId) || deleted;
    deleted = this.downloading.delete(blobId) || deleted;
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobWillDownload(blobId: string) {
    if (!this.willDownload.has(blobId)) {
      this.willDownload.add(blobId);
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobWillDownloadFinish(blobId: string) {
    const deleted = this.willDownload.delete(blobId);
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobError(blobId: string, errorMessage: string) {
    this.error.set(blobId, errorMessage);
    this.statusUpdatedSubject$.next(blobId);
  }

  remoteOverCapacity() {
    if (!this.overCapacity) {
      this.overCapacity = true;
      this.statusUpdatedSubject$.next(true);
    }
  }

  remoteOverCapacityFree() {
    if (this.overCapacity) {
      this.overCapacity = false;
      this.statusUpdatedSubject$.next(true);
    }
  }

  blobOverSize(blobId: string) {
    this.overSize.add(blobId);
    this.statusUpdatedSubject$.next(blobId);
  }

  blobOverSizeWithError(blobId: string, errorMessage: string) {
    this.overSize.add(blobId);
    this.error.set(blobId, errorMessage);
    this.statusUpdatedSubject$.next(blobId);
  }

  blobErrorFree(blobId: string) {
    let deleted = false;
    deleted = this.error.delete(blobId) || deleted;
    deleted = this.overSize.delete(blobId) || deleted;
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }

  blobStateClear(blobId: string) {
    let deleted = false;
    deleted = this.toUpload.delete(blobId) || deleted;
    deleted = this.toDownload.delete(blobId) || deleted;
    deleted = this.willUpload.delete(blobId) || deleted;
    deleted = this.willDownload.delete(blobId) || deleted;
    deleted = this.uploading.delete(blobId) || deleted;
    deleted = this.downloading.delete(blobId) || deleted;
    deleted = this.error.delete(blobId) || deleted;
    deleted = this.overSize.delete(blobId) || deleted;
    if (deleted) {
      this.statusUpdatedSubject$.next(blobId);
    }
  }
}
