import { groupBy } from 'lodash-es';
import { nanoid } from 'nanoid';
import {
  BehaviorSubject,
  combineLatest,
  filter,
  first,
  lastValueFrom,
  map,
  Observable,
  ReplaySubject,
  share,
  shareReplay,
  startWith,
  Subject,
  throttleTime,
} from 'rxjs';
import {
  applyUpdate,
  type Doc as YDoc,
  encodeStateAsUpdate,
  Map as YMap,
  type Transaction as YTransaction,
} from 'yjs';

import type { DocRecord, DocStorage, PeerWorkspaceState } from '../storage';
import type { DocSync, DocSyncState } from '../sync/doc';
import { AsyncPriorityQueue } from '../utils/async-priority-queue';
import { isEmptyUpdate } from '../utils/is-empty-update';
import { takeUntilAbort } from '../utils/take-until-abort';
import { MANUALLY_STOP, throwIfAborted } from '../utils/throw-if-aborted';
import { whyNotSaved } from '../utils/why-not-saved';
import { mergeUpdates } from '../utils/yjs-codec';

const NBSTORE_ORIGIN = 'nbstore-frontend';

/** The sync works with this short code; people read the sentence. */
function inWords(syncError: string | null) {
  return syncError === 'invalid_binary'
    ? 'A document on Google Drive cannot be read. Its file is damaged.'
    : syncError;
}

type Job =
  | {
      type: 'load';
      docId: string;
    }
  | {
      type: 'save';
      docId: string;
      update: Uint8Array;
    }
  | {
      type: 'apply';
      docId: string;
      update: Uint8Array;
    };

interface DocFrontendOptions {
  mergeUpdates?: (updates: Uint8Array[]) => Promise<Uint8Array> | Uint8Array;
}

export type DocFrontendDocState = {
  /**
   * some data is available in yjs doc instance
   */
  ready: boolean;
  /**
   * data is loaded from local doc storage and applied to yjs doc instance
   */
  loaded: boolean;
  /**
   * some data is being applied to yjs doc instance, or some data is being saved to local doc storage
   */
  updating: boolean;
  /**
   * the doc is syncing with remote peers
   */
  syncing: boolean;
  /**
   * the doc is synced with remote peers
   */
  synced: boolean;
  /**
   * the doc is retrying to sync with remote peers
   */
  syncRetrying: boolean;
  /**
   * the error message when syncing with remote peers
   */
  syncErrorMessage: string | null;
};

export type DocFrontendState = {
  downloadProgress?: DocSyncState['downloadProgress'];
  /**
   * total number of docs
   */
  total: number;
  /**
   * number of docs that have been loaded to yjs doc instance
   */
  loaded: number;
  /**
   * some data is being applied to yjs doc instance, or some data is being saved to local doc storage
   */
  updating: boolean;
  /**
   * number of docs that are syncing with remote peers
   */
  syncing: number;
  /**
   * whether all docs are synced with remote peers
   */
  synced: boolean;
  /**
   * whether the doc is retrying to sync with remote peers
   */
  syncRetrying: boolean;
  /**
   * the error message when syncing with remote peers
   */
  syncErrorMessage: string | null;
  syncError?: DocSyncState['error'];
  /**
   * why edits cannot be saved on this device right now, for example a full disk
   */
  saveError: string | null;
};

/** Longest wait between two tries to save refused edits. */
const SAVE_RETRY_MAX_MS = 10_000;

export class DocFrontend {
  private readonly uniqueId = `frontend:${nanoid()}`;

  private readonly prioritySettings = new Map<string, number>();

  private readonly status = {
    docs: new Map<string, YDoc>(),
    connectedDocs: new Set<string>(),
    readyDocs: new Set<string>(),
    jobDocQueue: new AsyncPriorityQueue(),
    jobMap: new Map<string, Job[]>(),
    currentJob: null as { docId: string; jobs: Job[] } | null,
    /** Docs whose jobs failed. Their edits stay queued for the next try. */
    failed: new Map<string, string>(),
  };

  /** First wait before the jobs of failed docs are tried again. */
  saveRetryMs = 1000;
  private retryWaitMs = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;

  private readonly statusUpdatedSubject$ = new Subject<string>();

  private readonly abort = new AbortController();

  constructor(
    public readonly storage: DocStorage,
    private readonly sync: DocSync,
    readonly options: DocFrontendOptions = {}
  ) {}

  private readonly pendingCreates$ = new BehaviorSubject<string[]>([]);
  private readonly stopped$ = new BehaviorSubject(false);
  readonly workspaceState$ = combineLatest([
    this.sync.workspaceState$.pipe(startWith(null)),
    this.pendingCreates$,
    this.stopped$,
  ]).pipe(
    map(([state, pending, stopped]): PeerWorkspaceState | null => {
      if (stopped)
        return state ? { ...state, ready: false, docs: [], clocks: {} } : null;
      if (!state && pending.length === 0) return null;
      const current = state ?? {
        ready: false,
        cacheToken: 0,
        docs: [],
        clocks: {},
      };
      const ids = new Set(current.docs.map(doc => doc.docId));
      return {
        ...current,
        docs: [
          ...current.docs,
          ...pending
            .filter(id => !ids.has(id))
            .map(docId => ({
              docId,
              timestamp: Date.now(),
              lifecycle: null,
              lifecycleChangedAt: null,
              pendingCreate: true,
            })),
        ],
      };
    }),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  createDoc(docId: string) {
    this.pendingCreates$.next([...this.pendingCreates$.value, docId]);
    return this.sync.createDoc(docId).finally(() => {
      this.pendingCreates$.next(
        this.pendingCreates$.value.filter(id => id !== docId)
      );
    });
  }

  refreshWorkspaceState() {
    return this.sync.refreshWorkspaceState();
  }

  async retryDoc(docId: string) {
    // A storage notification may have been missed while the app was suspended.
    // Replay the local record without echoing it back as a user edit.
    const doc = this.status.docs.get(docId);
    if (!doc) return;
    const record = await this.storage.getDoc(docId);
    if (this.abort.signal.aborted || this.status.docs.get(docId) !== doc)
      return;
    if (record && !isEmptyUpdate(record.bin)) {
      this.applyUpdate(docId, record.bin);
      this.status.readyDocs.add(docId);
      this.statusUpdatedSubject$.next(docId);
    }
    await this.sync.retryDoc(docId);
  }

  async applyDocLifecycle(
    docId: string,
    lifecycle: 'trash' | 'restore' | 'delete'
  ) {
    if (!this.storage.applyDocLifecycle) {
      throw new Error('Document lifecycle is unavailable');
    }
    return this.storage.applyDocLifecycle(docId, lifecycle);
  }

  private _docState$(docId: string): Observable<DocFrontendDocState> {
    const frontendState$ = new Observable<{
      ready: boolean;
      loaded: boolean;
      updating: boolean;
    }>(subscribe => {
      const next = () => {
        subscribe.next({
          ready: this.status.readyDocs.has(docId),
          loaded: this.status.connectedDocs.has(docId),
          updating:
            (this.status.jobMap.get(docId)?.length ?? 0) > 0 ||
            this.status.currentJob?.docId === docId,
        });
      };
      next();
      return this.statusUpdatedSubject$.subscribe(updatedId => {
        if (updatedId === docId) next();
      });
    });
    const syncState$ = this.sync.docState$(docId);
    return combineLatest([frontendState$, syncState$]).pipe(
      map(([frontend, sync]) => ({
        ...frontend,
        synced: sync.synced,
        syncing: sync.syncing,
        syncRetrying: sync.retrying,
        syncErrorMessage: inWords(sync.errorMessage),
      }))
    );
  }

  docState$(docId: string): Observable<DocFrontendDocState> {
    return this._docState$(docId).pipe(
      throttleTime(1000, undefined, {
        trailing: true,
        leading: true,
      })
    );
  }

  private readonly _state$ = combineLatest([
    new Observable<{
      total: number;
      loaded: number;
      updating: boolean;
      saveError: string | null;
    }>(subscriber => {
      const next = () => {
        subscriber.next({
          total: this.status.docs.size,
          loaded: this.status.connectedDocs.size,
          updating:
            this.status.jobMap.size > 0 || this.status.currentJob !== null,
          saveError: this.saveError(),
        });
      };
      next();
      return this.statusUpdatedSubject$.subscribe(() => {
        next();
      });
    }),
    this.sync.state$,
  ]).pipe(
    map(([frontend, sync]) => ({
      total: sync.total ?? frontend.total,
      loaded: frontend.loaded,
      updating: frontend.updating,
      saveError: frontend.saveError,
      syncing: sync.syncing,
      synced: sync.synced,
      downloadProgress: sync.downloadProgress,
      syncRetrying: sync.retrying,
      syncErrorMessage: inWords(sync.errorMessage),
      syncError: sync.error,
    })),
    share({
      connector: () => new ReplaySubject(1),
    })
  ) satisfies Observable<DocFrontendState>;

  state$ = this._state$.pipe(
    throttleTime(1000, undefined, {
      leading: true,
      trailing: true,
    })
  );

  start() {
    if (this.abort.signal.aborted) {
      throw new Error('doc frontend can only start once');
    }
    this.mainLoop(this.abort.signal).catch(error => {
      console.error(error);
    });
  }

  stop() {
    this.stopped$.next(true);
    clearTimeout(this.retryTimer);
    this.abort.abort(MANUALLY_STOP);
  }

  // Navigation needs the current queue, not the throttled sync indicator.
  get hasPendingWrites() {
    const { currentJob, jobMap } = this.status;
    if (currentJob?.jobs.some(job => job.type === 'save')) return true;
    for (const jobs of jobMap.values()) {
      if (jobs.some(job => job.type === 'save')) return true;
    }
    return false;
  }

  /** The reason, if edits of a doc wait for a storage that refused them. */
  private saveError() {
    const { failed, jobMap, currentJob } = this.status;
    for (const [docId, error] of failed) {
      // A retry that is still running has not saved anything yet.
      const retrying = currentJob?.docId === docId ? currentJob.jobs : [];
      const waiting = jobMap.get(docId) ?? [];
      if ([...waiting, ...retrying].some(job => job.type === 'save')) {
        return error;
      }
    }
    return null;
  }

  /**
   * Keep the jobs of a doc that storage refused, and try all such docs again
   * later. One full disk must not end the loop that saves every other edit.
   */
  private retryLater(docId: string, jobs: Job[], error: unknown) {
    console.error('failed to load or save a doc, will retry', docId, error);
    const { failed, jobMap, jobDocQueue } = this.status;
    failed.set(docId, whyNotSaved(error));
    jobMap.set(docId, [...jobs, ...(jobMap.get(docId) ?? [])]);
    if (this.retryTimer !== undefined) return;
    this.retryWaitMs = Math.min(
      this.retryWaitMs ? this.retryWaitMs * 2 : this.saveRetryMs,
      SAVE_RETRY_MAX_MS
    );
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      for (const id of failed.keys()) {
        jobDocQueue.push(id, this.prioritySettings.get(id) ?? 0);
      }
    }, this.retryWaitMs);
  }

  private async mainLoop(signal?: AbortSignal) {
    await this.storage.connection.waitForConnected(signal);
    const dispose = this.storage.subscribeDocUpdate((record, origin) => {
      this.event.onStorageUpdate(record, origin);
    });
    const disposeDelete = this.storage.subscribeDocDelete?.(docId => {
      const doc = this.status.docs.get(docId);
      if (doc) this.disconnectDoc(doc);
    });
    try {
      // wait for storage to connect
      await Promise.race([
        this.storage.connection.waitForConnected(signal),
        new Promise((_, reject) => {
          signal?.addEventListener('abort', reason => {
            reject(reason);
          });
        }),
      ]);

      while (true) {
        throwIfAborted(signal);

        const docId = await this.status.jobDocQueue.asyncPop(undefined, signal);
        if (this.retryTimer !== undefined && this.status.failed.has(docId)) {
          // Its jobs wait for the retry.
          this.statusUpdatedSubject$.next(docId);
          continue;
        }
        const jobs = this.status.jobMap.get(docId);
        this.status.jobMap.delete(docId);

        if (!jobs) {
          this.statusUpdatedSubject$.next(docId);
          continue;
        }

        this.status.currentJob = { docId, jobs };
        this.statusUpdatedSubject$.next(docId);

        const { apply, load, save } = groupBy(jobs, job => job.type) as {
          [key in Job['type']]?: Job[];
        };

        let left = jobs;
        try {
          if (load?.length) {
            await this.jobs.load(load[0] as any, signal);
          }

          for (const applyJob of apply ?? []) {
            await this.jobs.apply(applyJob as any, signal);
          }

          left = save ?? [];
          if (save?.length) {
            await this.jobs.save(docId, save as any, signal);
          }
          if (this.status.failed.delete(docId)) this.retryWaitMs = 0;
        } catch (error) {
          throwIfAborted(signal);
          const doc = this.status.docs.get(docId);
          if (error instanceof Error && error.name === 'DOC_DELETED') {
            if (doc) this.disconnectDoc(doc);
          } else if (doc) {
            this.retryLater(docId, left, error);
          }
        }

        this.status.currentJob = null;
        this.statusUpdatedSubject$.next(docId);
      }
    } finally {
      dispose();
      disposeDelete?.();
    }
  }

  /**
   * Connect a doc to the frontend, the doc will sync with the doc storage.
   * @param doc - The doc to connect
   */
  connectDoc(doc: YDoc) {
    this._connectDoc(doc);
  }

  readonly jobs = {
    load: async (job: Job & { type: 'load' }, signal?: AbortSignal) => {
      const doc = this.status.docs.get(job.docId);
      if (!doc) {
        return;
      }
      const existingData = encodeStateAsUpdate(doc);

      if (!isEmptyUpdate(existingData)) {
        this.schedule({
          type: 'save',
          docId: doc.guid,
          update: existingData,
        });
      }

      // mark doc as loaded
      doc.emit('sync', [true, doc]);

      const docRecord = await this.storage.getDoc(job.docId);
      throwIfAborted(signal);
      if (this.status.docs.get(job.docId) !== doc) return;

      if (docRecord && !isEmptyUpdate(docRecord.bin)) {
        this.applyUpdate(job.docId, docRecord.bin);

        this.status.readyDocs.add(job.docId);
      }

      this.status.connectedDocs.add(job.docId);
      this.statusUpdatedSubject$.next(job.docId);
    },
    save: async (
      docId: string,
      jobs: (Job & { type: 'save' })[],
      signal?: AbortSignal
    ) => {
      if (!this.status.docs.has(docId)) {
        return;
      }
      if (this.status.connectedDocs.has(docId)) {
        const merged = await this.mergeUpdates(
          jobs.map(j => j.update).filter(update => !isEmptyUpdate(update))
        );
        throwIfAborted(signal);
        await this.storage.pushDocUpdate(
          {
            docId,
            bin: merged,
          },
          this.uniqueId
        );
      }
    },
    apply: async (job: Job & { type: 'apply' }, signal?: AbortSignal) => {
      throwIfAborted(signal);
      if (!this.status.docs.has(job.docId)) {
        return;
      }
      if (this.status.connectedDocs.has(job.docId)) {
        this.applyUpdate(job.docId, job.update);
      }
      if (!isEmptyUpdate(job.update)) {
        this.status.readyDocs.add(job.docId);
        this.statusUpdatedSubject$.next(job.docId);
      }
    },
  };

  event = {
    onStorageUpdate: (update: DocRecord, origin?: string) => {
      if (origin !== this.uniqueId) {
        this.schedule({
          type: 'apply',
          docId: update.docId,
          update: update.bin,
        });
      }
    },
  };

  /**
   * Disconnect a doc from the frontend, the doc will stop syncing with the doc storage.
   * It's not recommended to use this method directly, better to use `doc.destroy()`.
   *
   * @param doc - The doc to disconnect
   */
  disconnectDoc(doc: YDoc) {
    this.status.docs.delete(doc.guid);
    this.status.connectedDocs.delete(doc.guid);
    this.status.readyDocs.delete(doc.guid);
    this.status.jobDocQueue.remove(doc.guid);
    this.status.jobMap.delete(doc.guid);
    this.status.failed.delete(doc.guid);
    this.statusUpdatedSubject$.next(doc.guid);
    doc.off('update', this.handleDocUpdate);
  }

  addPriority(id: string, priority: number) {
    const undoSyncPriority = this.sync?.addPriority(id, priority);
    const oldPriority = this.prioritySettings.get(id) ?? 0;
    const newPriority = oldPriority + priority;

    this.prioritySettings.set(id, newPriority);
    this.status.jobDocQueue.setPriority(id, newPriority);

    return () => {
      const currentPriority = this.prioritySettings.get(id) ?? 0;
      const restoredPriority = currentPriority - priority;
      this.prioritySettings.set(id, restoredPriority);
      this.status.jobDocQueue.setPriority(id, restoredPriority);

      undoSyncPriority?.();
    };
  }

  private _connectDoc(doc: YDoc) {
    if (this.status.docs.has(doc.guid)) {
      throw new Error('doc already connected');
    }
    this.schedule({
      type: 'load',
      docId: doc.guid,
    });

    this.status.docs.set(doc.guid, doc);
    this.statusUpdatedSubject$.next(doc.guid);

    doc.on('update', this.handleDocUpdate);

    doc.on('destroy', () => {
      this.disconnectDoc(doc);
    });
  }

  private schedule(job: Job) {
    const priority = this.prioritySettings.get(job.docId) ?? 0;
    this.status.jobDocQueue.push(job.docId, priority);

    const existingJobs = this.status.jobMap.get(job.docId) ?? [];
    existingJobs.push(job);
    this.status.jobMap.set(job.docId, existingJobs);
    this.statusUpdatedSubject$.next(job.docId);
  }

  private isApplyingUpdate = false;

  applyUpdate(docId: string, update: Uint8Array) {
    const doc = this.status.docs.get(docId);
    if (doc && !isEmptyUpdate(update)) {
      try {
        this.isApplyingUpdate = true;
        applyUpdate(doc, update, NBSTORE_ORIGIN);
      } catch (err) {
        console.error('failed to apply update yjs doc', err);
      } finally {
        this.isApplyingUpdate = false;
      }
    }
  }

  private readonly handleDocUpdate = (
    update: Uint8Array,
    origin: any,
    doc: YDoc,
    transaction: YTransaction
  ) => {
    if (origin === NBSTORE_ORIGIN) {
      return;
    }
    if (this.isApplyingUpdate && BUILD_CONFIG.debug) {
      let changedList = '';
      for (const [changed, keys] of transaction.changed) {
        for (const key of keys) {
          if (changed instanceof YMap && key) {
            changedList += `${key} => ${changed.get(key)}\n`;
          }
        }
      }
      console.warn(`⚠️ When nbstore applies a remote update, some code triggers a local change to the doc.
This will causes the document's 'edited by' to become the current user, even if the user has not actually modified the document.
This is usually caused by a coding error and needs to be fixed by the developer.
Changed:
${changedList}
`);
    }
    if (!this.status.docs.has(doc.guid)) {
      return;
    }

    this.schedule({
      type: 'save',
      docId: doc.guid,
      update,
    });
  };

  protected mergeUpdates(updates: Uint8Array[]) {
    return mergeUpdates(
      updates.filter(bin => !isEmptyUpdate(bin)),
      this.options?.mergeUpdates
    );
  }

  async waitForUpdated(docId?: string, abort?: AbortSignal) {
    const source$: Observable<DocFrontendDocState | DocFrontendState> = docId
      ? this._docState$(docId)
      : this._state$;
    await lastValueFrom(
      source$.pipe(
        filter(status => !status.updating),
        takeUntilAbort(abort),
        first()
      )
    );
    return;
  }

  async waitForDocLoaded(docId: string, abort?: AbortSignal) {
    await lastValueFrom(
      this._docState$(docId).pipe(
        filter(state => state.loaded),
        takeUntilAbort(abort),
        first()
      )
    );
  }

  async waitForSynced(docId?: string, abort?: AbortSignal) {
    await this.waitForUpdated(docId, abort);
    await this.sync.waitForSynced(docId, abort);
  }

  async waitForDocReady(docId: string, abort?: AbortSignal) {
    await lastValueFrom(
      this._docState$(docId).pipe(
        filter(state => state.ready),
        takeUntilAbort(abort),
        first()
      )
    );
  }

  async resetSync() {
    await this.sync.resetSync();
  }
}
