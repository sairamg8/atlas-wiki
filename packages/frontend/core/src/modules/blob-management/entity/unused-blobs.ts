import { DebugLogger } from '@affine/debug';
import type { ListedBlobRecord } from '@affine/nbstore';
import {
  effect,
  Entity,
  fromPromise,
  LiveData,
  onStart,
} from '@toeverything/infra';
import { isEqual } from 'lodash-es';
import {
  catchError,
  EMPTY,
  finalize,
  firstValueFrom,
  switchMap,
  tap,
} from 'rxjs';
import { applyUpdate, Doc as YDoc, encodeStateAsUpdate } from 'yjs';

import type { WorkspaceService } from '../../workspace';
import type { WorkspaceFlavoursService } from '../../workspace/services/flavours';

const logger = new DebugLogger('unused-blobs');

export class UnusedBlobs extends Entity {
  constructor(
    private readonly flavoursService: WorkspaceFlavoursService,
    private readonly workspaceService: WorkspaceService
  ) {
    super();
  }

  isLoading$ = new LiveData(false);
  unusedBlobs$ = new LiveData<ListedBlobRecord[]>([]);

  readonly revalidate = effect(
    switchMap(() =>
      fromPromise(async signal => {
        return await this.getUnusedBlobs(signal);
      }).pipe(
        tap(data => {
          this.unusedBlobs$.setValue(data);
        }),
        catchError(error => {
          logger.error(error);
          return EMPTY;
        }),
        onStart(() => {
          this.unusedBlobs$.setValue([]);
          this.isLoading$.setValue(true);
        }),
        finalize(() => this.isLoading$.setValue(false))
      )
    )
  );

  private get flavourProvider() {
    return this.flavoursService.flavours$.value.find(
      f => f.flavour === this.workspaceService.workspace.flavour
    );
  }

  async listManageableBlobs() {
    const blobs = await this.flavourProvider?.listManageableBlobs(
      this.workspaceService.workspace.id
    );
    return blobs;
  }

  async deleteBlob(blob: string, permanent: boolean) {
    await this.flavourProvider?.deleteManagedBlob(
      this.workspaceService.workspace.id,
      blob,
      permanent
    );
    // The server deletes its own copy; a local workspace may sync with Drive.
    const { workspace } = this.workspaceService;
    if (permanent && workspace.flavour === 'local') {
      await workspace.engine.blob.deleteRemote(blob);
    }
  }

  async getUnusedBlobs(abortSignal?: AbortSignal) {
    await this.workspaceService.workspace.engine.doc.waitForSynced(
      undefined,
      abortSignal
    );

    const blobs = await this.listManageableBlobs();
    const unusedKeys = await this.findUnusedKeys(
      new Set(blobs?.map(blob => blob.key)),
      abortSignal
    );
    abortSignal?.throwIfAborted();

    return blobs?.filter(blob => unusedKeys.has(blob.key)) ?? [];
  }

  /**
   * Keeps every key whose text appears anywhere in a document: blocks, table
   * cells, avatars, or a place that a later version adds.
   */
  private async findUnusedKeys(
    unusedKeys: Set<string>,
    signal?: AbortSignal
  ): Promise<Set<string>> {
    const workspace = this.workspaceService.workspace;
    const frontend = workspace.engine.doc;
    const storage = frontend.storage;
    const inventory = workspace.engine.usesWorkspaceState
      ? await firstValueFrom(frontend.workspaceState$)
      : null;
    if (workspace.engine.usesWorkspaceState && !inventory?.ready) {
      throw new Error('Document inventory is not ready');
    }
    const clocks = await storage.getDocTimestamps();
    const docIds = new Set([
      ...Object.keys(clocks),
      ...(inventory?.docs.map(doc => doc.docId) ?? []),
      ...Object.keys(inventory?.clocks ?? {}),
    ]);
    for (const docId of docIds) {
      signal?.throwIfAborted();
      const record = await storage.getDoc(docId);
      if (!record) throw new Error('Document source is unavailable');
      const doc = new YDoc({ guid: docId });
      try {
        applyUpdate(doc, record.bin);
        if (doc.store.pendingStructs || doc.store.pendingDs) {
          throw new Error('Document blob references are incomplete');
        }
        // A Yjs update holds all text of the doc as plain UTF-8, and encoding
        // it again leaves out deleted content.
        const content = new TextDecoder().decode(encodeStateAsUpdate(doc));
        for (const key of unusedKeys) {
          if (content.includes(key)) unusedKeys.delete(key);
        }
      } finally {
        doc.destroy();
      }
    }
    signal?.throwIfAborted();
    const currentClocks = await storage.getDocTimestamps();
    if (!isEqual(clocks, currentClocks)) {
      throw new Error(
        'Document sources changed while checking blob references'
      );
    }
    if (
      inventory &&
      !isEqual(inventory, await firstValueFrom(frontend.workspaceState$))
    ) {
      throw new Error(
        'Document inventory changed while checking blob references'
      );
    }
    return unusedKeys;
  }
}
