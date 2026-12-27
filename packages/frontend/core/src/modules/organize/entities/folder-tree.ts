import { Entity, LiveData } from '@toeverything/infra';
import { combineLatest, distinctUntilChanged, map } from 'rxjs';

import {
  parseTrashedFolderData,
  TRASH_PARENT_ID,
  type TrashedFolderData,
} from '../constants';
import type { FolderStore } from '../stores/folder';
import { FolderNode } from './folder-node';

export interface TrashedFolder extends TrashedFolderData {
  /** Id of the `trashed-folder` record (use for restore / delete). */
  id: string;
  /** The folder itself, still holding its subtree. */
  folder: FolderNode | null;
  name: string;
}

export class FolderTree extends Entity {
  constructor(private readonly folderStore: FolderStore) {
    super();
  }

  readonly rootFolder = this.framework.createEntity(FolderNode, {
    id: null,
  });

  isLoading$ = this.folderStore.watchIsLoading();

  // get folder by id; none while it is in Trash, on its own or with a parent
  folderNode$(id: string) {
    return LiveData.from(
      combineLatest([
        this.folderStore.watchNodeInfo(id),
        this.trashedNodeIds$.pipe(
          map(ids => ids.has(id)),
          distinctUntilChanged()
        ),
      ]).pipe(
        map(([info, inTrash]) => {
          if (!info || inTrash) {
            return null;
          }
          return this.framework.createEntity(FolderNode, {
            id,
          });
        })
      ),
      null
    );
  }

  /** Every row in Trash, so that a favourite folder there is not shown. */
  private readonly trashedNodeIds$ = LiveData.from<Set<string>>(
    this.folderStore.watchAllNodes().pipe(
      map(rows => {
        const childrenOf = new Map<string, string[]>();
        for (const { id, parentId } of rows) {
          if (!parentId) continue;
          const siblings = childrenOf.get(parentId);
          if (siblings) siblings.push(id);
          else childrenOf.set(parentId, [id]);
        }
        const ids = new Set<string>();
        const add = (parentId: string) =>
          childrenOf.get(parentId)?.forEach(id => {
            ids.add(id);
            add(id);
          });
        add(TRASH_PARENT_ID);
        return ids;
      })
    ),
    new Set()
  );

  /** Folders in Trash, newest first. */
  readonly trashedFolders$ = LiveData.from<TrashedFolder[]>(
    this.folderStore.watchTrashedFolders().pipe(
      map(records =>
        records
          .map(record => {
            const root = this.folderStore.trashedFolderRoot(record.id);
            return {
              ...parseTrashedFolderData(record.data),
              id: record.id,
              name: root?.data ?? '',
              folder: root
                ? this.framework.createEntity(FolderNode, { id: root.id })
                : null,
            };
          })
          .sort((a, b) => b.trashedAt - a.trashedAt)
      )
    ),
    []
  );

  /** Docs the Trash page shows inside a folder. */
  readonly docIdsInTrashedFolders$ = LiveData.from<Set<string>>(
    // Every row: a doc can leave a trashed folder on another device.
    this.folderStore.watchAllNodes().pipe(
      map(
        () =>
          new Set(
            this.folderStore.childrenOf(TRASH_PARENT_ID).flatMap(record => {
              const root = this.folderStore.trashedFolderRoot(record.id);
              return root ? this.folderStore.docIdsInFolder(root.id) : [];
            })
          )
      )
    ),
    new Set()
  );

  /**
   * Docs in a trashed folder that no other folder in Trash holds: deleting it
   * for good may take these along. None for a record without its folder. That
   * is a leftover from two devices trashing one folder; the other record has it.
   */
  docIdsOnlyIn(id: string): string[] {
    const folders = this.trashedFolders$.value.filter(f => f.folder);
    const inside = (f?: TrashedFolder) => f?.folder?.docIdsInside() ?? [];
    const elsewhere = new Set(
      folders.filter(f => f.id !== id).flatMap(f => [...f.docIds, ...inside(f)])
    );
    return inside(folders.find(f => f.id === id)).filter(
      docId => !elsewhere.has(docId)
    );
  }

  /** Puts the folder back; returns the doc ids to take out of Trash. */
  restoreTrashedFolder(id: string) {
    return this.folderStore.restoreTrashedFolder(id);
  }

  /** Removes the folder for good; returns the doc ids that were inside. */
  deleteTrashedFolder(id: string) {
    return this.folderStore.deleteTrashedFolder(id);
  }
}
