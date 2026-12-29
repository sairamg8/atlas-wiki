import { remove } from 'lodash-es';
import { nanoid } from 'nanoid';
import {
  BehaviorSubject,
  Observable,
  ReplaySubject,
  share,
  Subject,
} from 'rxjs';

import type {
  DocRecord,
  DocStorage,
  DocSyncStorage,
  DocUpdate,
  DownloadProgress,
  PeerWorkspaceState,
} from '../../storage';
import { DummyDocSyncStorage } from '../../storage/dummy/doc-sync';
import { AsyncPriorityQueue } from '../../utils/async-priority-queue';
import { ClockMap } from '../../utils/clock';
import { isEmptyUpdate } from '../../utils/is-empty-update';
import { throwIfAborted } from '../../utils/throw-if-aborted';
import {
  diffUpdate,
  encodeStateVectorFromUpdate,
  hasMissingDependencies,
  mergeUpdates,
} from '../../utils/yjs-codec';
import type { DocSyncState } from './index';

type Job =
  | {
      type: 'connect';
      docId: string;
      pullOnly?: boolean;
      forcePull?: boolean;
    }
  | {
      type: 'push';
      docId: string;
      update?: Uint8Array;
      clock: Date;
    }
  | {
      type: 'pull';
      docId: string;
      remoteClock?: Date;
    }
  | {
      type: 'pullAndPush';
      docId: string;
    }
  | {
      type: 'save';
      docId: string;
      update?: Uint8Array;
      remoteClock: Date;
    };

interface Status {
  docs: Set<string>;
  connectedDocs: Set<string>;
  docErrors: Map<string, Error>;
  retryOnLocalUpdate: Set<string>;
  /** Failed uploads and downloads in a row, per doc. */
  failedTransfers: Map<string, number>;
  jobDocQueue: AsyncPriorityQueue;
  jobMap: Map<string, Job[]>;
  currentDocId: string | null;
  remoteClocks: ClockMap;
  remoteStateVectors: Map<string, Uint8Array>;
  syncing: boolean;
  retrying: boolean;
  skipped: boolean;
  errorMessage: string | null;
}

interface PeerState {
  downloadProgress?: DownloadProgress;
  total: number;
  syncing: number;
  retrying: boolean;
  synced: boolean;
  errorMessage: string | null;
  error?: DocSyncState['error'];
}

interface PeerDocState {
  syncing: boolean;
  synced: boolean;
  retrying: boolean;
  errorMessage: string | null;
}

interface DocSyncPeerOptions {
  isDeleted?: (docId: string) => boolean;
  onRemoteDocDeleted?: (docId: string) => void | Promise<void>;
  mergeUpdates?: (updates: Uint8Array[]) => Promise<Uint8Array> | Uint8Array;
}

function isRemotePermissionError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }
  const name = error.name.toUpperCase();
  return (
    name === 'DOC_ACTION_DENIED' ||
    name === 'SPACE_ACCESS_DENIED' ||
    name === 'ACCESS_DENIED'
  );
}

/** The remote could not take or give this doc now; a later try can work. */
const TRANSFER_ERRORS = ['DOC_UPLOAD_FAILED', 'DOC_DOWNLOAD_FAILED'];

function isDocScopedError(error: unknown) {
  // SPACE_ACCESS_DENIED means the whole workspace was deleted/revoked on Drive;
  // let it break out to mainLoop so sync stops instead of masking it per doc.
  if (
    error instanceof Error &&
    error.name.toUpperCase() === 'SPACE_ACCESS_DENIED'
  ) {
    return false;
  }
  return (
    isRemotePermissionError(error) ||
    (error instanceof Error && error.message === 'invalid_binary') ||
    (error instanceof Error &&
      ([
        'DOC_INCOMPLETE',
        'DOC_NOT_FOUND',
        'DOC_DELETED',
        'DOC_UPDATE_INVALID',
        'DOC_UPDATE_TOO_LARGE',
        ...TRANSFER_ERRORS,
      ].includes(error.name) ||
        error.name === 'DISK_SOURCE_EXPORT_FAILED' ||
        error.name === 'DISK_SOURCE_REVIEW_REQUIRED'))
  );
}

function incompleteDocError() {
  return Object.assign(
    new Error(
      'Missing note history. Open Atlas on the original device to finish syncing.'
    ),
    { name: 'DOC_INCOMPLETE' }
  );
}

function isEqualUint8Arrays(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false;
    }
  }

  return true;
}

/**
 *
 * @param local - local doc data
 * @param localSv - local doc state vector
 * @param remoteDiff - remote doc data diff with local doc state vector,
 * should calculated by `Y.diffUpdate(remoteDocData, localSv)`
 * @param remoteSv - remote doc state vector
 * @returns null if no diff, otherwise return the diff data
 */
function docDiffUpdate(
  local: Uint8Array,
  localSv: Uint8Array,
  remoteDiff: Uint8Array,
  remoteSv: Uint8Array
) {
  // if localSv is not equal to remoteSv, return the diff data
  if (!isEqualUint8Arrays(localSv, remoteSv)) {
    return diffUpdate(local, remoteSv);
  }

  // localDiff is the deletedSet of local doc
  const localDiff = diffUpdate(local, localSv);

  // if localDiff is equal to remoteDiff, return null, means no diff
  if (isEqualUint8Arrays(localDiff, remoteDiff)) {
    return null;
  } else {
    // otherwise, return the diff data
    return diffUpdate(local, remoteSv);
  }
}

export class DocSyncPeer {
  /**
   * random unique id for recognize self in "update" event
   */
  private readonly uniqueId = `sync:${this.peerId}:${nanoid()}`;
  private readonly prioritySettings = new Map<string, number>();

  readonly syncMetadata: DocSyncStorage;
  readonly workspaceState$ = new BehaviorSubject<PeerWorkspaceState | null>(
    this.remote.workspaceStateScope
      ? { ready: false, cacheToken: 0, docs: [], clocks: {} }
      : null
  );
  private metadataPeer = this.remote.workspaceStateScope ?? this.peerId;
  // Older indexed peers acknowledged partial Yjs documents. Revalidate each
  // existing pull once, retaining the original local push and deletion clocks.
  private get pullPeer() {
    return this.remote.hasCompleteDocIndex
      ? this.metadataPeer + ':verified-v1'
      : this.metadataPeer;
  }
  private inventoryRefresh?: Promise<void>;
  private inventoryDirty = false;
  private signal?: AbortSignal;
  private readonly remoteDeletedDocs = new Set<string>();

  private eligible(docId: string) {
    if (this.options.isDeleted?.(docId)) return false;
    const state = this.workspaceState$.value;
    // Atlas: apart from the line above, which AFFiNE changes in 0.27.6.
    if (docId !== this.local.spaceId && this.remoteDeletedDocs.has(docId)) {
      return false;
    }
    return (
      !this.remote.workspaceStateScope ||
      docId === this.local.spaceId ||
      this.remote.localReservedDocIds?.includes(docId) ||
      !!state?.docs.some(doc => doc.docId === docId) ||
      (!!state && Object.hasOwn(state.clocks, docId))
    );
  }

  /**
   * The remote can be another copy than last time: a different Google account,
   * or a new folder after the old one was deleted on Drive. What was pushed to
   * and pulled from the old copy says nothing about this one. The first copy
   * keeps the plain peer id, so marks written before this check stay valid.
   */
  private async resolveMetadataPeer() {
    const { remoteId } = this.remote;
    if (!remoteId) return;
    const ownerPeer = this.peerId + ':owner';
    let [owner] = Object.keys(
      await this.syncMetadata.getPeerRemoteClocks(ownerPeer)
    );
    if (!owner) {
      owner = remoteId;
      await this.syncMetadata.setPeerRemoteClock(ownerPeer, {
        docId: owner,
        timestamp: new Date(),
      });
    }
    this.metadataPeer =
      owner === remoteId ? this.peerId : `${this.peerId}:${remoteId}`;
  }

  private async readWorkspaceState(signal = this.signal) {
    const state = await this.syncMetadata.getPeerWorkspaceState(
      this.metadataPeer,
      this.local.spaceId
    );
    if (
      signal?.aborted ||
      state.cacheToken <= (this.workspaceState$.value?.cacheToken ?? -1)
    )
      return;
    this.workspaceState$.next(state);
    const allowed = new Set([
      ...state.docs.map(doc => doc.docId),
      ...Object.keys(state.clocks),
      this.local.spaceId,
    ]);
    for (const docId of this.status.docs) {
      if (!this.eligible(docId)) {
        this.status.docs.delete(docId);
        this.status.connectedDocs.delete(docId);
        this.status.jobDocQueue.remove(docId);
        this.status.jobMap.delete(docId);
        this.status.docErrors.delete(docId);
      }
    }
    for (const doc of state.docs)
      this.status.remoteClocks.setIfBigger(doc.docId, new Date(doc.timestamp));
    for (const [docId, timestamp] of Object.entries(state.clocks))
      this.status.remoteClocks.setIfBigger(docId, new Date(timestamp));
    for (const docId of allowed) this.actions.addDoc(docId);
    this.statusUpdatedSubject$.next(true);
  }

  private async revokeWorkspaceState(signal = this.signal) {
    throwIfAborted(signal);
    await this.syncMetadata.invalidatePeerWorkspaceState(
      this.metadataPeer,
      this.local.spaceId
    );
    while (true) {
      const state = await this.syncMetadata.getPeerWorkspaceState(
        this.metadataPeer,
        this.local.spaceId
      );
      if (
        await this.syncMetadata.installPeerWorkspaceState(
          this.metadataPeer,
          this.local.spaceId,
          state.cacheToken,
          { docs: [], clocks: {} }
        )
      )
        break;
    }
    await this.readWorkspaceState(signal);
  }

  /** The title lives in the workspace document. A matching timestamp for the
   * body doesn't guarantee that all its Yjs dependencies reached this device. */
  async retryDoc(docId: string) {
    if (
      !this.remote.hasCompleteDocIndex ||
      !this.remote.refreshDocIndex ||
      !this.eligible(docId)
    )
      return;
    await this.remote.refreshDocIndex(true);
    if (this.signal?.aborted || !this.eligible(docId)) return;
    // Use the regular queue so local edits, tombstones and checkpoints are
    // handled in the same order as a normal connection.
    if (this.status.docErrors.get(docId)?.name === 'DOC_INCOMPLETE') {
      this.status.docErrors.delete(docId);
    }
    this.actions.addDoc(docId);
    this.schedule({ type: 'connect', docId, forcePull: true });
  }

  async refreshWorkspaceState(invalidate = true) {
    if (this.remote.refreshDocIndex) return this.remote.refreshDocIndex();
    const getWorkspaceState = this.remote.getWorkspaceState?.bind(this.remote);
    if (!this.remote.workspaceStateScope || !getWorkspaceState) return;
    if (invalidate)
      await this.syncMetadata.invalidatePeerWorkspaceState(
        this.metadataPeer,
        this.local.spaceId
      );
    this.inventoryDirty = true;
    if (this.inventoryRefresh) return this.inventoryRefresh;
    const signal = this.signal;
    const refresh = async () => {
      while (this.inventoryDirty) {
        this.inventoryDirty = false;
        throwIfAborted(signal);
        const before = await this.syncMetadata.getPeerWorkspaceState(
          this.metadataPeer,
          this.local.spaceId
        );
        const state = await getWorkspaceState();
        throwIfAborted(signal);
        if (
          !(await this.syncMetadata.installPeerWorkspaceState(
            this.metadataPeer,
            this.local.spaceId,
            before.cacheToken,
            state
          ))
        ) {
          this.inventoryDirty = true;
          continue;
        }
        await this.readWorkspaceState(signal);
      }
    };
    const running = refresh()
      .catch(async error => {
        throwIfAborted(signal);
        if (isRemotePermissionError(error))
          await this.revokeWorkspaceState(signal);
        throw error;
      })
      .finally(() => {
        if (this.inventoryRefresh === running)
          this.inventoryRefresh = undefined;
      });
    this.inventoryRefresh = running;
    return running;
  }

  async createDoc(docId: string) {
    await Promise.all([
      this.local.connection.waitForConnected(),
      this.syncMetadata.connection.waitForConnected(),
    ]);
    const clock = await this.local.pushDocUpdate({
      docId,
      bin: new Uint8Array([0, 0]),
      createForPeer: this.metadataPeer,
    });
    await this.readWorkspaceState();
    return clock;
  }

  private async readRemoteDiff(
    docId: string,
    local: DocRecord | null,
    signal?: AbortSignal
  ) {
    const state =
      local && !isEmptyUpdate(local.bin)
        ? encodeStateVectorFromUpdate(local.bin)
        : new Uint8Array();
    if (!this.remote.hasCompleteDocIndex)
      return this.remote.getDocDiff(docId, state);

    // Drive has to merge all files locally anyway. Validate that complete
    // merge before diffing: a local state vector could hide a missing prefix.
    const remote = await this.remote.getDocDiff(docId);
    if (!remote || isEmptyUpdate(remote.missing)) {
      // A first upload has no remote base to satisfy a partial local update.
      // Do not publish that tail or acknowledge it as a complete document.
      if (
        local &&
        !isEmptyUpdate(local.bin) &&
        hasMissingDependencies(local.bin)
      ) {
        throw incompleteDocError();
      }
      return remote;
    }
    let full = remote.missing;
    let timestamp = remote.timestamp;
    if (hasMissingDependencies(full)) {
      const repaired =
        local && !isEmptyUpdate(local.bin)
          ? await mergeUpdates([local.bin, full])
          : null;
      if (
        !repaired ||
        this.remote.isReadonly ||
        hasMissingDependencies(repaired)
      ) {
        throw incompleteDocError();
      }
      throwIfAborted(signal);
      // Append the complete union, preserving other devices' files and edits.
      ({ timestamp } = await this.pushRemote({ docId, bin: repaired }));
      full = repaired;
    }
    return {
      docId,
      timestamp,
      state:
        full === remote.missing
          ? remote.state
          : encodeStateVectorFromUpdate(full),
      missing: state.length ? diffUpdate(full, state) : full,
    };
  }

  private async pushRemote(update: DocUpdate) {
    const creating =
      this.workspaceState$.value?.docs.some(
        doc => doc.docId === update.docId && doc.pendingCreate
      ) ?? false;
    const result = await this.remote.pushDocUpdate(
      { ...update, intent: creating ? 'create' : 'update' },
      this.uniqueId
    );
    this.status.failedTransfers.delete(update.docId);
    if (creating) {
      await this.refreshWorkspaceState();
      await this.syncMetadata.confirmPeerDocCreate(
        this.metadataPeer,
        update.docId
      );
      await this.readWorkspaceState();
    }
    return result;
  }

  constructor(
    readonly peerId: string,
    readonly local: DocStorage,
    syncMetadata: DocSyncStorage,
    readonly remote: DocStorage,
    readonly options: DocSyncPeerOptions = {}
  ) {
    this.syncMetadata =
      remote.syncMetadataScope === 'connection'
        ? new DummyDocSyncStorage()
        : syncMetadata;
  }

  private status: Status = {
    docs: new Set<string>(),
    connectedDocs: new Set<string>(),
    docErrors: new Map<string, Error>(),
    retryOnLocalUpdate: new Set<string>(),
    failedTransfers: new Map<string, number>(),
    jobDocQueue: new AsyncPriorityQueue(),
    jobMap: new Map(),
    currentDocId: null,
    remoteClocks: new ClockMap(new Map()),
    remoteStateVectors: new Map(),
    syncing: false,
    retrying: false,
    skipped: false,
    errorMessage: null,
  };
  private readonly statusUpdatedSubject$ = new Subject<string | true>();

  private async acknowledgeRemoteSourceUpdate(docId: string) {
    if (!this.remote.acknowledgeDocUpdate) {
      return;
    }
    const local = await this.local.getDoc(docId);
    if (local) {
      await this.remote.acknowledgeDocUpdate(docId, local.bin);
    }
  }

  private async prepareRemoteDoc(docId: string) {
    if (!this.remote.prepareDocImport) {
      return;
    }
    const local = await this.local.getDoc(docId);
    const root = await this.local.getDoc(this.local.spaceId);
    await this.remote.prepareDocImport(
      docId,
      local?.bin ?? null,
      root?.bin ?? null
    );
  }

  private pollError: string | null = null;
  private downloadProgress?: DownloadProgress;

  private get currentErrorMessage() {
    return (
      this.status.errorMessage ??
      this.pollError ??
      this.status.docErrors.values().next().value?.message ??
      null
    );
  }

  private get currentError(): DocSyncState['error'] {
    const rootError = this.status.docErrors.get(this.local.spaceId);
    const entry = rootError
      ? ([this.local.spaceId, rootError] as const)
      : this.status.docErrors.entries().next().value;
    if (!entry) return undefined;
    const [docId, error] = entry;
    return {
      docId,
      name: error.name,
      data: 'data' in error ? error.data : undefined,
    };
  }

  peerState$ = new Observable<PeerState>(subscribe => {
    const next = () => {
      if (this.status.skipped) {
        subscribe.next({
          total: 0,
          syncing: 0,
          synced: true,
          retrying: false,
          errorMessage: null,
        });
      } else if (!this.status.syncing) {
        subscribe.next({
          total: this.status.docs.size,
          syncing: this.status.docs.size,
          synced: false,
          retrying: this.status.retrying,
          errorMessage: this.currentErrorMessage,
          error: this.currentError,
        });
      } else {
        const syncing =
          this.status.jobMap.size +
          (this.status.currentDocId !== null &&
          !this.status.jobMap.has(this.status.currentDocId)
            ? 1
            : 0);
        subscribe.next({
          total: this.status.docs.size,
          syncing: syncing,
          downloadProgress: this.downloadProgress,
          retrying: this.status.retrying,
          errorMessage: this.currentErrorMessage,
          error: this.currentError,
          synced:
            syncing === 0 &&
            this.status.docErrors.size === 0 &&
            !this.pollError,
        });
      }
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

  docState$(docId: string) {
    return new Observable<PeerDocState>(subscribe => {
      const next = () => {
        const docErrorMessage =
          this.status.docErrors.get(docId)?.message ?? null;
        if (this.status.skipped) {
          subscribe.next({
            syncing: false,
            synced: true,
            retrying: false,
            errorMessage: null,
          });
          return;
        }
        const pending =
          this.status.currentDocId === docId || this.status.jobMap.has(docId);
        const removed =
          this.options.isDeleted?.(docId) ||
          (this.workspaceState$.value?.ready === true && !this.eligible(docId));
        subscribe.next({
          syncing:
            this.status.currentDocId === docId ||
            (!docErrorMessage &&
              (pending || (!removed && !this.status.connectedDocs.has(docId)))),
          synced:
            !pending &&
            (removed ||
              (!docErrorMessage && this.status.connectedDocs.has(docId))),
          retrying: !removed && this.status.retrying,
          errorMessage: removed
            ? null
            : (docErrorMessage ?? this.status.errorMessage),
        });
      };
      next();
      return this.statusUpdatedSubject$.subscribe(updatedId => {
        if (updatedId === true || updatedId === docId) next();
      });
    });
  }

  private readonly jobs = {
    connect: async (
      docId: string,
      signal?: AbortSignal,
      pullOnly = false,
      forcePull = false
    ) => {
      if (pullOnly) {
        // Drive's bulk inventory already checked all three clocks. Pull still
        // reads the live local state vector and records the actual checkpoints.
        await this.jobs.pull(docId, signal);
        this.status.connectedDocs.add(docId);
        this.statusUpdatedSubject$.next(docId);
        return;
      }
      if (
        this.workspaceState$.value?.docs.some(
          doc => doc.docId === docId && doc.pendingCreate
        )
      ) {
        const local = await this.local.getDoc(docId);
        if (local) {
          const { timestamp } = await this.pushRemote({
            docId,
            bin: local.bin,
          });
          await this.syncMetadata.setPeerPushedClock(this.metadataPeer, {
            docId,
            timestamp: local.timestamp,
          });
          this.status.remoteClocks.setIfBigger(docId, timestamp);
          this.status.connectedDocs.add(docId);
        }
        return;
      }
      await this.prepareRemoteDoc(docId);
      const pushedClock =
        (await this.syncMetadata.getPeerPushedClock(this.metadataPeer, docId))
          ?.timestamp ?? null;
      const clock = await this.local.getDocTimestamp(docId);
      const remoteClock = this.status.remoteClocks.get(docId);

      throwIfAborted(signal);
      if (
        !this.remote.isReadonly &&
        clock &&
        ((this.remote.hasCompleteDocIndex && !remoteClock.getTime()) ||
          pushedClock === null ||
          pushedClock.getTime() < clock.timestamp.getTime())
      ) {
        await this.jobs.pullAndPush(docId, signal);
      } else {
        // no need to push
        const pulled =
          (
            await this.syncMetadata.getPeerPulledRemoteClock(
              this.pullPeer,
              docId
            )
          )?.timestamp ?? null;
        const hasRemoteClock = remoteClock.getTime() > 0;
        const hasPulled = pulled !== null && pulled.getTime() > 0;
        if (
          forcePull ||
          (hasRemoteClock
            ? !hasPulled ||
              (pulled !== null && pulled.getTime() < remoteClock.getTime())
            : (this.prioritySettings.get(docId) ?? 0) > 0 &&
              (!clock || !hasPulled))
        ) {
          await this.jobs.pull(docId, signal);
        }
      }

      this.status.connectedDocs.add(docId);
      this.statusUpdatedSubject$.next(docId);
    },
    push: async (
      docId: string,
      jobs: (Job & { type: 'push' })[],
      signal?: AbortSignal
    ) => {
      if (this.status.connectedDocs.has(docId) && !this.remote.isReadonly) {
        const maxClock = jobs.reduce(
          (a, b) => (a.getTime() > b.clock.getTime() ? a : b.clock),
          new Date(0)
        );

        if (jobs.some(job => job.update && !isEmptyUpdate(job.update))) {
          const remoteState = this.status.remoteStateVectors.get(docId);
          const diff = await this.local.getDocDiff(docId, remoteState);
          if (diff) {
            const update = diff.missing;
            if (!isEmptyUpdate(update)) {
              // An empty note may have connected before its first local edit.
              // Without a remote state vector this is a full update, not a diff.
              if (
                this.remote.hasCompleteDocIndex &&
                !remoteState &&
                hasMissingDependencies(update)
              ) {
                await this.jobs.pullAndPush(docId, signal);
                return;
              }
              const { timestamp } = await this.pushRemote({
                docId,
                bin: update,
              });
              this.schedule({ type: 'save', docId, remoteClock: timestamp });
            }
            this.status.remoteStateVectors.set(docId, diff.state);
            await this.syncMetadata.setPeerPushedClock(this.metadataPeer, {
              docId,
              timestamp: diff.timestamp,
            });
            return;
          }
        }
        throwIfAborted(signal);
        await this.syncMetadata.setPeerPushedClock(this.metadataPeer, {
          docId,
          timestamp: maxClock,
        });
      }
    },
    pullAndPush: async (docId: string, signal?: AbortSignal) => {
      const localDocRecord = await this.local.getDoc(docId);

      const remoteDocRecord = await this.readRemoteDiff(
        docId,
        localDocRecord,
        signal
      );

      if (remoteDocRecord) {
        const {
          missing: newData,
          state: serverStateVector,
          timestamp: remoteClock,
        } = remoteDocRecord;
        this.status.remoteStateVectors.set(docId, serverStateVector);
        throwIfAborted(signal);
        const { timestamp: localClock } = await this.local.pushDocUpdate(
          {
            bin: newData,
            docId,
          },
          this.uniqueId
        );
        await this.acknowledgeRemoteSourceUpdate(docId);
        throwIfAborted(signal);
        await this.syncMetadata.setPeerPulledRemoteClock(this.pullPeer, {
          docId,
          timestamp: remoteClock,
        });
        if (
          !this.remote.isReadonly &&
          localDocRecord &&
          !isEmptyUpdate(localDocRecord.bin)
        ) {
          const diff =
            serverStateVector && serverStateVector.length > 0
              ? docDiffUpdate(
                  localDocRecord.bin,
                  encodeStateVectorFromUpdate(localDocRecord.bin),
                  newData,
                  serverStateVector
                )
              : diffUpdate(localDocRecord.bin, new Uint8Array([0]));
          if (diff && !isEmptyUpdate(diff)) {
            throwIfAborted(signal);
            const { timestamp: remoteClock } = await this.pushRemote({
              bin: diff,
              docId,
            });
            this.schedule({
              type: 'save',
              docId,
              remoteClock,
            });
          }
        }
        throwIfAborted(signal);
        if (!this.remote.isReadonly) {
          this.schedule({ type: 'push', docId, clock: localClock });
        }
      } else {
        if (localDocRecord) {
          await this.acknowledgeRemoteSourceUpdate(docId);
          if (!this.remote.isReadonly && !isEmptyUpdate(localDocRecord.bin)) {
            throwIfAborted(signal);
            const { timestamp: remoteClock } = await this.pushRemote({
              bin: diffUpdate(localDocRecord.bin, new Uint8Array([0])),
              docId,
            });
            this.schedule({
              type: 'save',
              docId,
              remoteClock,
            });
          }
          if (!this.remote.isReadonly) {
            this.schedule({
              type: 'push',
              docId,
              clock: localDocRecord.timestamp,
            });
            await this.syncMetadata.setPeerPushedClock(this.metadataPeer, {
              docId,
              timestamp: localDocRecord.timestamp,
            });
          }
        }
      }
      this.status.connectedDocs.add(docId);
    },
    pull: async (docId: string, signal?: AbortSignal) => {
      await this.prepareRemoteDoc(docId);
      const docRecord = await this.local.getDoc(docId);

      const serverDoc = await this.readRemoteDiff(docId, docRecord, signal);
      if (!serverDoc) {
        await this.acknowledgeRemoteSourceUpdate(docId);
        return;
      }
      const { missing: newData, timestamp: remoteClock } = serverDoc;
      this.status.remoteStateVectors.set(docId, serverDoc.state);
      throwIfAborted(signal);
      // A reconnect may verify bytes already delivered live. Avoid another
      // local write and index update when there is nothing to merge.
      if (
        this.remote.hasCompleteDocIndex &&
        docRecord &&
        isEmptyUpdate(newData)
      ) {
        await this.syncMetadata.setPeerPulledRemoteClock(this.pullPeer, {
          docId,
          timestamp: remoteClock,
        });
        return;
      }
      const { timestamp } = await this.local.pushDocUpdate(
        {
          docId,
          bin: newData,
        },
        this.uniqueId
      );
      await this.acknowledgeRemoteSourceUpdate(docId);
      throwIfAborted(signal);
      await this.syncMetadata.setPeerPulledRemoteClock(this.pullPeer, {
        docId,
        timestamp: remoteClock,
      });
      this.schedule({ type: 'push', docId, clock: timestamp });
    },
    save: async (
      docId: string,
      jobs: (Job & { type: 'save' })[],
      signal?: AbortSignal
    ) => {
      const remoteClock = jobs.reduce(
        (a, b) => (a.getTime() > b.remoteClock.getTime() ? a : b.remoteClock),
        new Date(0)
      );
      if (this.status.docs.has(docId)) {
        const data = jobs
          .map(j => j.update)
          .filter((update): update is Uint8Array =>
            update ? !isEmptyUpdate(update) : false
          );
        const update =
          data.length > 0 ? await this.mergeUpdates(data) : new Uint8Array();

        throwIfAborted(signal);
        if (!isEmptyUpdate(update)) {
          const { timestamp } = await this.local.pushDocUpdate(
            {
              docId,
              bin: update,
            },
            this.uniqueId
          );
          await this.acknowledgeRemoteSourceUpdate(docId);

          // schedule push job to mark the timestamp as pushed timestamp
          this.schedule({ type: 'push', docId, clock: timestamp });
        }
        throwIfAborted(signal);

        // Drive files arrive independently and can finish out of order.
        // Neither a live file nor our own upload acknowledges earlier files.
        // Only pull/pullAndPush have compared the whole indexed document.
        if (this.remote.hasCompleteDocIndex) return;
        await this.syncMetadata.setPeerPulledRemoteClock(this.pullPeer, {
          docId,
          timestamp: remoteClock,
        });
      }
    },
  };

  private readonly actions = {
    updateRemoteClock: (docId: string, remoteClock: Date) => {
      if (this.status.docErrors.has(docId)) {
        return;
      }
      this.status.remoteClocks.setIfBigger(docId, remoteClock);
      this.statusUpdatedSubject$.next(docId);
    },
    addDoc: (docId: string, pullOnly = false) => {
      if (this.eligible(docId) && !this.status.docs.has(docId)) {
        this.status.docs.add(docId);
        this.statusUpdatedSubject$.next(docId);
        this.schedule({ type: 'connect', docId, pullOnly });
      }
    },
  };

  readonly events = {
    localUpdated: ({
      docId,
      update,
      clock,
    }: {
      docId: string;
      update: Uint8Array;
      clock: Date;
    }) => {
      if (this.status.docErrors.get(docId)?.name === 'DOC_INCOMPLETE') {
        this.status.docErrors.delete(docId);
        this.schedule({ type: 'connect', docId, forcePull: true });
        return;
      }
      if (this.status.retryOnLocalUpdate.delete(docId)) {
        this.status.docErrors.delete(docId);
        this.schedule({ type: 'connect', docId });
        return;
      }
      if (
        this.status.docErrors.get(docId)?.message === 'invalid_binary' &&
        this.status.currentDocId !== docId
      ) {
        this.schedule({ type: 'pull', docId });
        return;
      }

      if (!this.eligible(docId)) return;
      this.actions.addDoc(docId);

      this.schedule({
        type: 'push',
        docId,
        clock,
        update,
      });
    },
    remoteUpdated: ({
      docId,
      update,
      remoteClock,
      origin,
    }: {
      docId: string;
      update: Uint8Array;
      remoteClock: Date;
      origin?: string;
    }) => {
      if (
        origin === 'disk:source-discovered' &&
        this.status.retryOnLocalUpdate.delete(docId)
      ) {
        this.status.docErrors.delete(docId);
        this.schedule({ type: 'connect', docId });
        return;
      }
      const error = this.status.docErrors.get(docId);
      if (error && isRemotePermissionError(error)) {
        return;
      }

      this.status.remoteClocks.setIfBigger(docId, remoteClock);
      if (!this.eligible(docId)) return;
      this.actions.addDoc(docId);

      if (error?.name === 'DOC_INCOMPLETE') {
        this.status.docErrors.delete(docId);
        this.schedule({ type: 'connect', docId, forcePull: true });
      } else if (isEmptyUpdate(update)) {
        this.schedule({ type: 'pull', docId, remoteClock });
      } else {
        this.schedule({
          type: 'save',
          docId,
          remoteClock: remoteClock,
          update,
        });
      }
    },
  };

  async mainLoop(signal?: AbortSignal) {
    this.signal = signal;
    if (this.remote.workspaceStateScope) {
      await Promise.all([
        this.local.connection.waitForConnected(signal),
        this.syncMetadata.connection.waitForConnected(signal),
      ]);
      await this.readWorkspaceState();
    }
    while (true) {
      let shouldRetry = true;
      try {
        await this.retryLoop(signal);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        shouldRetry = !isRemotePermissionError(err);
        if (!shouldRetry && this.remote.workspaceStateScope)
          await this.revokeWorkspaceState(signal);
        console.warn(
          shouldRetry
            ? 'Sync error, retry in 5s'
            : 'Sync stopped due to remote permission error',
          err
        );
        this.status.errorMessage =
          err instanceof Error ? err.message : `${err}`;
        this.status.retrying = shouldRetry;
        this.statusUpdatedSubject$.next(true);
      } finally {
        // reset all status
        this.status = {
          docs: new Set(),
          connectedDocs: new Set(),
          docErrors: new Map(),
          retryOnLocalUpdate: new Set(),
          failedTransfers: new Map(),
          jobDocQueue: new AsyncPriorityQueue(),
          jobMap: new Map(),
          currentDocId: null,
          remoteClocks: new ClockMap(new Map()),
          remoteStateVectors: new Map(),
          syncing: false,
          skipped: false,
          // tell ui to show retrying status
          retrying: shouldRetry,
          // error message from last retry
          errorMessage: this.status.errorMessage,
        };
        this.statusUpdatedSubject$.next(true);
      }
      if (!shouldRetry) {
        return;
      }
      // wait for 5s before next retry
      await Promise.race([
        new Promise<void>(resolve => {
          setTimeout(resolve, 5000);
        }),
        new Promise((_, reject) => {
          // exit if manually stopped
          if (signal?.aborted) {
            reject(signal.reason);
          }
          signal?.addEventListener('abort', () => {
            reject(signal.reason);
          });
        }),
      ]);
    }
  }

  /**
   * Drive already has a complete index in memory. A single global watermark
   * can hide edits to other docs made by a device whose clock is behind.
   * Compare each doc with its own durable checkpoints in three bulk reads.
   */
  private async connectIndexedDocs(signal: AbortSignal) {
    const [local, remote, pushed, pulled, remoteDeleted] = await Promise.all([
      this.local.getDocTimestamps(),
      this.remote.getDocTimestamps(),
      this.syncMetadata.getPeerPushedClocks(this.metadataPeer),
      this.syncMetadata.getPeerPulledRemoteClocks(this.pullPeer),
      this.remote.getDeletedDocIds?.() ?? Promise.resolve([] as string[]),
    ]);
    throwIfAborted(signal);
    for (const deletedId of remoteDeleted) {
      if (deletedId === this.local.spaceId) continue;
      this.remoteDeletedDocs.add(deletedId);
      if (this.options.onRemoteDocDeleted) {
        await this.options.onRemoteDocDeleted(deletedId);
      } else if (local[deletedId]) {
        await this.local.deleteDoc(deletedId);
      }
      delete local[deletedId];
    }
    for (const [id, time] of Object.entries(remote)) {
      this.status.remoteClocks.setIfBigger(id, time);
    }
    const ids = new Set([...Object.keys(local), ...Object.keys(remote)]);
    for (const [id, priority] of this.prioritySettings) {
      if (priority > 0) ids.add(id);
    }
    const downloads: string[] = [];
    for (const id of ids) {
      // Updates arriving during the reads already scheduled a live check.
      if (this.status.docs.has(id) || !this.eligible(id)) continue;
      if (
        local[id] &&
        remote[id] &&
        pushed[id] >= local[id] &&
        // Older clients persisted device time here. A future checkpoint
        // must not hide a newer Drive upload after a clock correction.
        pulled[id]?.getTime() === remote[id].getTime()
      ) {
        this.status.docs.add(id);
        this.status.connectedDocs.add(id);
      } else {
        const pullOnly = Boolean(
          remote[id] && (!local[id] || pushed[id] >= local[id])
        );
        this.actions.addDoc(id, pullOnly);
        if (remote[id] && this.remote.prefetchDocs) {
          downloads.push(id);
          // Keep the job in jobMap (and in sync progress), but don't block
          // the single writer on a slow background download. The root and
          // pending local edits can run immediately.
          if (pullOnly && id !== this.local.spaceId) {
            this.status.jobDocQueue.remove(id);
          }
        }
      }
    }
    downloads.sort((a, b) => this.getJobPriority(b) - this.getJobPriority(a));
    this.remote.prefetchDocs?.(downloads, signal, id => {
      if (
        !signal.aborted &&
        this.status.jobMap.has(id) &&
        this.status.currentDocId !== id &&
        this.eligible(id)
      ) {
        this.status.jobDocQueue.push(id, this.getJobPriority(id));
      }
    });
  }

  private async retryLoop(signal?: AbortSignal) {
    throwIfAborted(signal);
    if (this.local.isReadonly) {
      // Local is readonly, skip sync
      this.status.skipped = true;
      this.statusUpdatedSubject$.next(true);
      await new Promise((_, reject) => {
        signal?.addEventListener('abort', reason => {
          reject(reason);
        });
      });
      return;
    }
    const abort = new AbortController();

    signal?.addEventListener('abort', reason => {
      abort.abort(reason);
    });

    signal = abort.signal;

    const disposes: (() => void)[] = [];

    try {
      // wait for all storages to connect, timeout after 30s
      await Promise.race([
        Promise.all([
          this.local.connection.waitForConnected(signal),
          this.remote.connection.waitForConnected(signal),
          this.syncMetadata.connection.waitForConnected(signal),
        ]),
        new Promise<void>((_, reject) => {
          setTimeout(() => {
            reject(new Error('Connect to remote timeout'));
          }, 1000 * 30);
        }),
        new Promise((_, reject) => {
          signal?.addEventListener('abort', reason => {
            reject(reason);
          });
        }),
      ]);

      console.info('Remote sync started');
      await this.resolveMetadataPeer();

      // throw error if failed to connect
      for (const storage of [this.remote, this.local, this.syncMetadata]) {
        // abort if disconnected
        disposes.push(
          storage.connection.onStatusChanged((_status, error) => {
            abort.abort('Storage disconnected:' + error);
          })
        );
      }

      // reset retrying flag after connected with server
      this.status.retrying = false;
      this.status.errorMessage = null;
      this.statusUpdatedSubject$.next(true);

      // subscribe local doc updates
      disposes.push(
        this.local.subscribeDocUpdate((update, origin) => {
          if (
            origin === this.uniqueId ||
            origin?.startsWith(
              `sync:${this.peerId}:`
              // skip if peerId is same
            )
          ) {
            return;
          }
          const changed = () =>
            this.events.localUpdated({
              docId: update.docId,
              clock: update.timestamp,
              update: update.bin,
            });
          if (update.createForPeer === this.metadataPeer) {
            this.readWorkspaceState()
              .then(changed)
              .catch(error => abort.abort(error));
          } else changed();
        })
      );
      const unsubscribeDelete = this.local.subscribeDocDelete?.(() => {
        this.readWorkspaceState().catch(error => abort.abort(error));
      });
      if (unsubscribeDelete) disposes.push(unsubscribeDelete);
      // subscribe remote doc updates
      const offPoll = this.remote.subscribePollError?.(message => {
        this.pollError = message;
        this.statusUpdatedSubject$.next(true);
      });
      if (offPoll) disposes.push(offPoll);
      const offProgress = this.remote.subscribeDownloadProgress?.(progress => {
        this.downloadProgress = progress;
        this.statusUpdatedSubject$.next(true);
      });
      if (offProgress) disposes.push(offProgress);
      const offRemoteDelete = this.remote.subscribeRemoteDocDelete?.(docId => {
        if (docId === this.local.spaceId) return;
        this.remoteDeletedDocs.add(docId);
        const purge = this.options.onRemoteDocDeleted
          ? Promise.resolve(this.options.onRemoteDocDeleted(docId))
          : this.removeDocs([docId]).then(() => this.local.deleteDoc(docId));
        purge.catch(error => {
          console.warn('Failed to purge remotely deleted doc', docId, error);
        });
      });
      if (offRemoteDelete) disposes.push(offRemoteDelete);
      disposes.push(
        this.remote.subscribeDocUpdate(({ bin, docId, timestamp }, origin) => {
          if (origin === this.uniqueId) {
            return;
          }
          this.events.remoteUpdated({
            docId,
            update: bin,
            remoteClock: timestamp,
            origin,
          });
        })
      );

      if (this.remote.workspaceStateScope) {
        await this.readWorkspaceState();
        const dispose = this.remote.subscribeWorkspaceStateInvalidation?.(
          () => {
            this.refreshWorkspaceState().catch(error => abort.abort(error));
          }
        );
        if (dispose) disposes.push(dispose);
        await this.refreshWorkspaceState();
        const localClocks = await this.local.getDocTimestamps();
        for (const docId of this.remote.localReservedDocIds ?? []) {
          if (Object.hasOwn(localClocks, docId)) this.actions.addDoc(docId);
        }
      } else if (this.remote.hasCompleteDocIndex) {
        await this.connectIndexedDocs(signal);
      } else {
        // add all docs from local
        const localDocs = Object.keys(await this.local.getDocTimestamps());
        throwIfAborted(signal);
        for (const docId of localDocs) {
          this.actions.addDoc(docId);
        }

        const cachedClocks = await this.syncMetadata.getPeerRemoteClocks(
          this.peerId
        );
        this.status.remoteClocks.clear();
        throwIfAborted(signal);
        for (const [id, v] of Object.entries(cachedClocks)) {
          this.status.remoteClocks.set(id, v);
        }
        this.statusUpdatedSubject$.next(true);

        const newClocks = await this.remote.getDocTimestamps(
          this.remote.syncMetadataScope === 'connection'
            ? undefined
            : this.status.remoteClocks.max
        );
        for (const [id, v] of Object.entries(newClocks)) {
          this.status.remoteClocks.setIfBigger(id, v);
        }
        this.statusUpdatedSubject$.next(true);

        for (const [id, v] of Object.entries(newClocks)) {
          await this.syncMetadata.setPeerRemoteClock(this.metadataPeer, {
            docId: id,
            timestamp: v,
          });
        }

        // add all docs from remote
        for (const docId of this.status.remoteClocks.keys()) {
          this.actions.addDoc(docId);
        }
        for (const [docId, priority] of this.prioritySettings) {
          if (priority > 0) {
            this.actions.addDoc(docId);
          }
        }
      }

      // An empty queue only means "synced" once the inventory is complete.
      // Otherwise background prefetch closes the workspace before its first pull.
      this.status.syncing = true;
      this.statusUpdatedSubject$.next(true);

      while (true) {
        throwIfAborted(signal);

        const docId = await this.status.jobDocQueue.asyncPop(undefined, signal);

        while (true) {
          // batch process jobs for the same doc
          const jobs = this.status.jobMap.get(docId);
          if (!jobs || jobs.length === 0) {
            this.status.jobMap.delete(docId);
            this.statusUpdatedSubject$.next(docId);
            break;
          }

          const save = remove(jobs, j => j.type === 'save');
          if (save && save.length > 0) {
            if (
              !(await this.runRemoteDocJob(docId, signal, () =>
                this.jobs.save(
                  docId,
                  save as (Job & { type: 'save' })[],
                  signal
                )
              ))
            )
              break;
            continue;
          }
          const pull = remove(jobs, j => j.type === 'pull');
          if (pull && pull.length > 0) {
            if (
              !(await this.runRemoteDocJob(docId, signal, () =>
                this.jobs.pull(docId, signal)
              ))
            ) {
              break;
            }
            continue;
          }

          const connect = remove(jobs, j => j.type === 'connect');
          if (connect && connect.length > 0) {
            if (
              !(await this.runRemoteDocJob(docId, signal, () =>
                this.jobs.connect(
                  docId,
                  signal,
                  connect.every(
                    job => job.type === 'connect' && job.pullOnly
                  ) && !jobs.some(job => job.type === 'push'),
                  connect.some(job => job.type === 'connect' && job.forcePull)
                )
              ))
            ) {
              break;
            }
            continue;
          }

          const pullAndPush = remove(jobs, j => j.type === 'pullAndPush');
          if (pullAndPush && pullAndPush.length > 0) {
            if (
              !(await this.runRemoteDocJob(docId, signal, () =>
                this.jobs.pullAndPush(docId, signal)
              ))
            ) {
              break;
            }
            continue;
          }

          const push = remove(jobs, j => j.type === 'push');
          if (push && push.length > 0) {
            if (
              !(await this.runRemoteDocJob(docId, signal, () =>
                this.jobs.push(
                  docId,
                  push as (Job & { type: 'push' })[],
                  signal
                )
              ))
            ) {
              break;
            }
            continue;
          }
        }
      }
    } finally {
      abort.abort();
      for (const dispose of disposes) {
        dispose();
      }
      this.status.syncing = false;
      console.info('Remote sync ended');
    }
  }

  private async runRemoteDocJob(
    docId: string,
    signal: AbortSignal | undefined,
    job: () => Promise<void>
  ) {
    this.status.currentDocId = docId;
    this.statusUpdatedSubject$.next(docId);
    try {
      if (this.status.docErrors.get(docId)?.message === 'invalid_binary') {
        await this.prepareRemoteDoc(docId);
        await this.jobs.pullAndPush(docId, signal);
        const current = await this.local.getDoc(docId);
        // Raw appends and state-vector reads do not validate the delete set.
        if (current && !isEmptyUpdate(current.bin)) {
          diffUpdate(current.bin, new Uint8Array([0]));
        }
        throwIfAborted(signal);
        this.status.docErrors.delete(docId);
      } else {
        await job();
      }
      return true;
    } catch (error) {
      if (!isDocScopedError(error)) {
        throw error;
      }

      if (error instanceof Error && error.name === 'DOC_DELETED') {
        this.remoteDeletedDocs.add(docId);
        this.status.docs.delete(docId);
        this.status.connectedDocs.delete(docId);
        this.status.jobDocQueue.remove(docId);
        this.status.jobMap.delete(docId);
        this.status.docErrors.delete(docId);
        this.status.retryOnLocalUpdate.delete(docId);
        this.statusUpdatedSubject$.next(docId);
        this.statusUpdatedSubject$.next(true);
        return false;
      }

      const message = error instanceof Error ? error.message : String(error);
      console.warn('Sync paused for doc', {
        docId,
        error,
      });
      this.status.docErrors.set(
        docId,
        error instanceof Error ? error : new Error(message)
      );
      if (
        error instanceof Error &&
        (error.name === 'DISK_SOURCE_EXPORT_FAILED' ||
          error.name === 'DISK_SOURCE_REVIEW_REQUIRED')
      ) {
        this.status.retryOnLocalUpdate.add(docId);
      }
      if (error instanceof Error && TRANSFER_ERRORS.includes(error.name)) {
        this.retryTransferLater(docId, error, signal);
      }
      const pending = this.status.jobMap.get(docId) ?? [];
      remove(pending, job => job.type !== 'pull' && job.type !== 'save');
      if (!pending.length) this.status.jobMap.delete(docId);
      this.status.connectedDocs.delete(docId);
      this.statusUpdatedSubject$.next(docId);
      this.statusUpdatedSubject$.next(true);
      return false;
    } finally {
      this.status.currentDocId = null;
      if (!this.status.docs.has(docId)) {
        this.status.connectedDocs.delete(docId);
        this.status.docErrors.delete(docId);
      }
      this.statusUpdatedSubject$.next(docId);
    }
  }

  /** Try a failed transfer again after 5 s, 10 s, 20 s ... at most 5 minutes. */
  private retryTransferLater(
    docId: string,
    error: Error,
    signal?: AbortSignal
  ) {
    const failed = this.status.failedTransfers.get(docId) ?? 0;
    this.status.failedTransfers.set(docId, failed + 1);
    const timer = setTimeout(
      () => {
        if (this.status.docErrors.get(docId) !== error) return;
        this.status.docErrors.delete(docId);
        this.schedule({ type: 'connect', docId });
      },
      Math.min(5_000 * 2 ** failed, 5 * 60_000)
    );
    signal?.addEventListener('abort', () => clearTimeout(timer), {
      once: true,
    });
  }

  async removeDocs(docIds: readonly string[]) {
    for (const docId of docIds) {
      this.status.docs.delete(docId);
      this.status.connectedDocs.delete(docId);
      this.status.jobDocQueue.remove(docId);
      this.status.jobMap.delete(docId);
      this.status.docErrors.delete(docId);
      this.status.retryOnLocalUpdate.delete(docId);
      this.statusUpdatedSubject$.next(docId);
    }
    await new Promise<void>(resolve => {
      const idle = () =>
        this.status.currentDocId === null ||
        !docIds.includes(this.status.currentDocId);
      if (idle()) return resolve();
      const subscription = this.statusUpdatedSubject$.subscribe(() => {
        if (idle()) {
          subscription.unsubscribe();
          resolve();
        }
      });
    });
  }

  private schedule(job: Job) {
    if (!this.eligible(job.docId)) return;
    const error = this.status.docErrors.get(job.docId);
    if (
      error &&
      (job.type === 'connect' ||
        job.type === 'push' ||
        job.type === 'pullAndPush') &&
      !(
        job.type === 'push' &&
        error.message === 'invalid_binary' &&
        this.status.currentDocId === job.docId
      )
    ) {
      return;
    }

    const priority = this.getJobPriority(job.docId);
    this.status.jobDocQueue.push(job.docId, priority);

    const existingJobs = this.status.jobMap.get(job.docId) ?? [];
    existingJobs.push(job);
    this.status.jobMap.set(job.docId, existingJobs);
    this.statusUpdatedSubject$.next(job.docId);
  }

  private getJobPriority(docId: string) {
    return this.prioritySettings.get(docId) ?? 0;
  }

  addPriority(id: string, priority: number) {
    const oldPriority = this.prioritySettings.get(id) ?? 0;
    const newPriority = oldPriority + priority;
    this.prioritySettings.set(id, newPriority);
    if (
      this.remote.prefetchDocs &&
      this.status.syncing &&
      newPriority > oldPriority &&
      this.status.jobMap.has(id)
    ) {
      // An opened note can jump past speculative reads, even if it already
      // had a lower priority for a sidebar preview. Reuse its pending pull.
      if (this.status.currentDocId !== id) {
        this.status.jobDocQueue.push(id, newPriority);
      }
    } else {
      this.status.jobDocQueue.setPriority(id, this.getJobPriority(id));
      if (oldPriority <= 0 && newPriority > 0 && this.status.syncing) {
        if (!this.status.docs.has(id)) {
          this.actions.addDoc(id);
        } else {
          this.schedule({ type: 'connect', docId: id });
        }
      }
    }

    return () => {
      const currentPriority = this.prioritySettings.get(id) ?? 0;
      const restoredPriority = currentPriority - priority;
      this.prioritySettings.set(id, restoredPriority);
      this.status.jobDocQueue.setPriority(id, this.getJobPriority(id));
    };
  }

  protected mergeUpdates = (updates: Uint8Array[]) => {
    return mergeUpdates(
      updates.filter(bin => !isEmptyUpdate(bin)),
      this.options?.mergeUpdates
    );
  };
}
