import { LiveData, type ORMEntity, Store } from '@toeverything/infra';
import { isEqual } from 'lodash-es';
import {
  combineLatest,
  defer,
  distinctUntilChanged,
  map,
  type Observable,
  of,
  switchMap,
} from 'rxjs';

import type { WorkspaceDBService } from '../../db';
import type { AFFiNEWorkspaceDbSchema } from '../../db/schema';
import { findLoopHead } from '../loops';

type FolderRow = ORMEntity<AFFiNEWorkspaceDbSchema['folders']>;

/** Reads the `folders` table; FolderStore adds the changes. */
export class FolderReader extends Store {
  constructor(protected readonly dbService: WorkspaceDBService) {
    super();
  }

  watchNodeInfo(nodeId: string) {
    return this.dbService.db.folders.get$(nodeId);
  }

  /** What a folder shows; null is the top level of the docs' Folders. */
  watchNodeChildren(parentId: string | null): Observable<FolderRow[]> {
    const children$ = this.dbService.db.folders.find$({ parentId });
    if (parentId === null) {
      return combineLatest([children$, this.docsLoopHeads$]).pipe(
        map(([children, heads]) => [...children, ...heads])
      );
    }
    return combineLatest([children$, this.loopHeads$]).pipe(
      map(([children, heads]) =>
        children.filter(child => !heads.some(head => head.id === child.id))
      )
    );
  }

  /** Every row, for trees that are computed as a whole. */
  watchAllNodes() {
    return this.dbService.db.folders.find$();
  }

  childrenOf(parentId: string) {
    return this.dbService.db.folders.find({ parentId });
  }

  linksTo(docId: string) {
    return this.dbService.db.folders.find({ type: 'doc', data: docId });
  }

  /** A doc may be linked from more than one top-level folder. */
  docsInSameRoot(docId: string) {
    const roots = new Set<string>();
    for (const link of this.linksTo(docId)) {
      let folder = link.parentId;
      const head = this.loopHead(link.id);
      while (folder && this.isFolder(folder)) {
        const parent = this.parentOf(folder);
        if (folder === head || parent === null) {
          roots.add(folder);
          break;
        }
        folder = parent;
      }
    }
    return new Set([...roots].flatMap(root => this.docIdsInFolder(root)));
  }

  watchIsLoading() {
    return this.dbService.db.folders.isLoading$;
  }

  isFolder(nodeId: string): boolean {
    return this.dbService.db.folders.get(nodeId)?.type === 'folder';
  }

  /** The folder that stands at the top of the loop a node hangs in, if any. */
  loopHead(nodeId: string): string | null {
    return findLoopHead(nodeId, id => this.parentOf(id));
  }

  /** True for a loop that belongs to the Canvas section, not to Folders. */
  isCanvasLoop(headId: string): boolean {
    const docIds = this.docIdsInFolder(headId);
    return (
      docIds.length > 0 &&
      docIds.every(id => this.dbService.db.docProperties.get(id)?.isCanvas)
    );
  }

  /** As the sidebar shows it: nothing is above the head of a loop. */
  isAncestor(childId: string, ancestorId: string): boolean {
    if (childId === ancestorId) {
      return false;
    }
    const head = this.loopHead(childId);
    let current: string | null | undefined = childId;
    while (current && current !== head) {
      current = this.parentOf(current);
      if (current === ancestorId) {
        return true;
      }
    }
    return false;
  }

  /** Ids of the docs linked anywhere under a folder (subfolders included). */
  docIdsInFolder(folderId: string): string[] {
    const ids = new Set<string>();
    const head = this.loopHead(folderId);
    const stack = [folderId];
    while (stack.length > 0) {
      const parentId = stack.pop() as string;
      for (const child of this.dbService.db.folders.find({ parentId })) {
        if (child.type === 'folder' && child.id !== head) stack.push(child.id);
        else if (child.type === 'doc') ids.add(child.data);
      }
    }
    return [...ids];
  }

  private parentOf(nodeId: string) {
    return this.dbService.db.folders.get(nodeId)?.parentId;
  }

  private readonly loopHeads$ = LiveData.from<FolderRow[]>(
    defer(() => this.watchAllNodes()).pipe(
      map(rows => {
        const byId = new Map(rows.map(row => [row.id, row]));
        return rows.filter(
          row => findLoopHead(row.id, id => byId.get(id)?.parentId) === row.id
        );
      }),
      distinctUntilChanged(isEqual)
    ),
    []
  );

  private readonly docsLoopHeads$ = LiveData.from<FolderRow[]>(
    // Every row: what hangs in a loop decides which section shows it.
    combineLatest([this.loopHeads$, defer(() => this.watchAllNodes())]).pipe(
      switchMap(([heads]) =>
        heads.length === 0
          ? of([])
          : this.dbService.db.docProperties
              .select$('isCanvas')
              .pipe(map(() => heads.filter(row => !this.isCanvasLoop(row.id))))
      ),
      distinctUntilChanged(isEqual)
    ),
    []
  );
}
