import {
  BehaviorSubject,
  combineLatest,
  map,
  type Observable,
  of,
  ReplaySubject,
  share,
  switchMap,
  throttleTime,
} from 'rxjs';

import type {
  BlobRecord,
  BlobSource,
  BlobStorage,
  BlobSyncStorage,
} from '../../storage';
import type { PeerStorageOptions } from '../types';
import { ADDED_HERE, BlobSyncPeer, DELETED_HERE } from './peer';

export interface BlobSyncState {
  uploading: number;
  downloading: number;
  error: number;
  overCapacity: boolean;
}

export interface BlobSyncBlobState {
  needUpload: boolean;
  needDownload: boolean;
  uploading: boolean;
  downloading: boolean;
  errorMessage?: string | null;
  overSize: boolean;
}

export interface BlobSync {
  readonly state$: Observable<BlobSyncState>;
  blobState$(blobId: string): Observable<BlobSyncBlobState>;
  /**
   * Downloads a blob from all peers
   * @param blobId - The blob ID to download
   * @returns A promise that resolves to true when the download is complete from any peer, false if no peer has the blob
   *
   * @throws This method will throw an error if the download is aborted or fails due to network issues.
   */
  downloadBlob(blobId: string): Promise<boolean>;
  registerSource(source: BlobSource): Promise<void>;
  unregisterSource(source: BlobSource): Promise<void>;
  /**
   * Upload a blob to all peers
   * @param blob - The blob to upload
   * @param force - Whether to force upload the blob, even if it has already been uploaded
   * @returns A promise that resolves when the upload is complete, should always resolve to true
   *
   * @throws This method will throw an error if the upload is aborted or fails due to storage limitations.
   */
  uploadBlob(blob: BlobRecord, force?: boolean): Promise<true>;
  /** Upload a blob that a doc shows again to the peers that lost it. */
  restoreBlob(blobId: string): Promise<void>;
  /** Delete a blob from all writable peers for good, now or once they answer. */
  deleteBlob(blobId: string): Promise<void>;
  /**
   * Download all blobs from a peer
   * @param peerId - The peer id to download from, if not provided, all peers will be downloaded
   * @param signal - The abort signal
   * @returns A promise that resolves when the download is complete
   *
   * @throws This method will never throw an error, but the promise will reject if the signal is aborted.
   */
  fullDownload(peerId?: string, signal?: AbortSignal): Promise<void>;
}

export class BlobSyncImpl implements BlobSync {
  // abort all pending jobs when the sync is destroyed
  private abortController = new AbortController();
  private started = false;
  private readonly peers$ = new BehaviorSubject<BlobSyncPeer[]>([]);
  private get peers() {
    return this.peers$.value;
  }
  private running: Promise<unknown> = Promise.resolve();
  private readonly operations = new Set<Promise<unknown>>();
  private readonly sources = new Map<string, BlobSource>();
  private reconfiguration: Promise<void> | null = null;

  reconfigure(remotes: Record<string, BlobStorage>): Promise<void> {
    if (this.reconfiguration)
      return this.reconfiguration.then(() => this.reconfigure(remotes));
    const operation = (async () => {
      await this.stop();
      try {
        const peers = Object.entries(remotes).map(
          ([id, remote]) =>
            this.peers.find(
              peer => peer.peerId === id && peer.remote === remote
            ) ??
            new BlobSyncPeer(id, this.storages.local, remote, this.blobSync)
        );
        await Promise.all(
          peers
            .filter(peer => !this.peers.includes(peer))
            .flatMap(peer =>
              [...this.sources.values()].map(source =>
                peer.registerSource(source)
              )
            )
        );
        this.storages.remotes = remotes;
        this.peers$.next(peers);
      } finally {
        this.start();
      }
    })();
    this.reconfiguration = operation;
    const clear = () => {
      this.reconfiguration = null;
    };
    void operation.then(clear, clear);
    return operation;
  }

  private track<T>(operation: Promise<T>): Promise<T> {
    this.operations.add(operation);
    return operation.finally(() => this.operations.delete(operation));
  }

  readonly state$ = this.peers$.pipe(
    switchMap(peers =>
      peers.length ? combineLatest(peers.map(peer => peer.peerState$)) : of([])
    ),
    // Always deliver the final idle/error state, even on short transfers.
    // New subscribers (e.g. after fullDownload) start with the latest state.
    share({ connector: () => new ReplaySubject(1) }),
    throttleTime(1000, undefined, { leading: true, trailing: true }),
    map(allPeers =>
      allPeers.length === 0
        ? {
            uploading: 0,
            downloading: 0,
            error: 0,
            overCapacity: false,
          }
        : {
            uploading: allPeers.reduce((acc, peer) => acc + peer.uploading, 0),
            downloading: allPeers.reduce(
              (acc, peer) => acc + peer.downloading,
              0
            ),
            error: allPeers.reduce((acc, peer) => acc + peer.error, 0),
            overCapacity: allPeers.some(p => p.overCapacity),
          }
    )
  ) as Observable<BlobSyncState>;

  blobState$(blobId: string) {
    return this.peers$.pipe(
      switchMap(peers =>
        peers.length
          ? combineLatest(peers.map(peer => peer.blobPeerState$(blobId)))
          : of([])
      ),
      throttleTime(1000, undefined, { leading: true, trailing: true }),
      map(
        peers =>
          ({
            uploading: peers.some(p => p.uploading),
            downloading: peers.some(p => p.downloading),
            errorMessage: peers.find(p => p.errorMessage)?.errorMessage,
            overSize: peers.some(p => p.overSize),
            needUpload: peers.some(p => p.needUpload),
            needDownload: peers.some(p => p.needDownload),
          }) satisfies BlobSyncBlobState
      ),
      share({
        connector: () => new ReplaySubject(1),
      })
    );
  }

  constructor(
    readonly storages: PeerStorageOptions<BlobStorage>,
    readonly blobSync: BlobSyncStorage
  ) {
    this.peers$.next(
      Object.entries(storages.remotes).map(
        ([id, remote]) => new BlobSyncPeer(id, storages.local, remote, blobSync)
      )
    );
  }

  async downloadBlob(blobId: string): Promise<boolean> {
    await this.reconfiguration;
    const signal = this.abortController.signal;

    return this.track(
      new Promise<boolean>((resolve, reject) => {
        let completed = 0;
        const totalPeers = this.peers.length;

        if (totalPeers === 0) {
          resolve(false);
          return;
        }

        // download from all peers concurrently
        // resolve if any peer has success
        this.peers.forEach(peer => {
          this.track(peer.downloadBlob(blobId, signal))
            .then(result => {
              if (result === true) {
                // resolve if the peer has success
                resolve(true);
              }
            })
            .catch(err => {
              reject(err);
            })
            .finally(() => {
              completed++;
              if (completed === totalPeers) {
                // resolve if all peers finish
                resolve(false);
              }
            });
        });
      })
    );
  }

  async registerSource(source: BlobSource): Promise<void> {
    await this.reconfiguration;
    this.sources.set(JSON.stringify(source), source);
    await this.track(
      Promise.all(
        this.peers.map(peer =>
          peer.registerSource(source, this.abortController.signal)
        )
      )
    );
  }

  async unregisterSource(source: BlobSource): Promise<void> {
    await this.reconfiguration;
    this.sources.delete(JSON.stringify(source));
    await this.track(
      Promise.all(this.peers.map(peer => peer.unregisterSource(source)))
    );
  }

  async uploadBlob(blob: BlobRecord, force = false): Promise<true> {
    await this.reconfiguration;
    if (force && this.isSignedOut()) {
      // Remember it for the next sign-in.
      await this.blobSync.setBlobUploadedAt(ADDED_HERE, blob.key, new Date());
      await this.blobSync.setBlobUploadedAt(DELETED_HERE, blob.key, null);
    }
    return this.track(
      Promise.all(
        this.peers.map(p =>
          p.uploadBlob(blob, force, this.abortController.signal)
        )
      ).then(() => true as const)
    );
  }

  async restoreBlob(blobId: string): Promise<void> {
    await this.reconfiguration;
    await this.track(
      Promise.all(
        this.peers.map(p => p.restoreBlob(blobId, this.abortController.signal))
      )
    );
  }

  private isSignedOut() {
    return this.peers.every(p => p.remote.isReadonly);
  }

  async deleteBlob(blobId: string): Promise<void> {
    await this.reconfiguration;
    if (this.isSignedOut()) {
      await this.blobSync.setBlobUploadedAt(DELETED_HERE, blobId, new Date());
    }
    await this.track(
      Promise.all(
        this.peers.map(p => p.deleteBlob(blobId, this.abortController.signal))
      )
    );
  }

  // start the upload loop
  start() {
    if (this.started) {
      return;
    }
    this.started = true;
    if (this.abortController.signal.aborted)
      this.abortController = new AbortController();

    const signal = this.abortController.signal;
    this.running = Promise.allSettled(
      this.peers.map(p => p.fullUploadLoop(signal))
    );
  }

  // download all blobs from a peer
  async fullDownload(
    peerId?: string,
    outerSignal?: AbortSignal
  ): Promise<void> {
    await this.reconfiguration;
    return Promise.race([
      Promise.all(
        // oxlint-disable-next-line typescript/await-thenable
        peerId
          ? [this.fullDownloadPeer(peerId)]
          : this.peers.map(p => this.fullDownloadPeer(p.peerId))
      ),
      new Promise<void>((_, reject) => {
        // Reject the promise if the outer signal is aborted
        // The outer signal only controls the API promise, not the actual download process
        if (outerSignal?.aborted) {
          reject(outerSignal.reason);
        }
        outerSignal?.addEventListener('abort', reason => {
          reject(reason);
        });
      }),
    ]) as Promise<void>;
  }

  // cache the download promise for each peer
  // this is used to avoid downloading the same peer multiple times
  private readonly fullDownloadPromise = new Map<string, Promise<void>>();
  private fullDownloadPeer(peerId: string) {
    const peer = this.peers.find(p => p.peerId === peerId);
    if (!peer) {
      return;
    }
    const existing = this.fullDownloadPromise.get(peerId);
    if (existing) {
      return existing;
    }
    const promise = this.track(
      peer.fullDownload(this.abortController.signal)
    ).finally(() => {
      this.fullDownloadPromise.delete(peerId);
    });
    this.fullDownloadPromise.set(peerId, promise);
    return promise;
  }

  async stop(): Promise<void> {
    if (this.reconfiguration) {
      await this.reconfiguration.catch(() => {});
    }
    this.abortController.abort();
    this.started = false;
    await Promise.allSettled([this.running, ...this.operations]);
  }
}
