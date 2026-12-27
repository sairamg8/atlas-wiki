import { generateFractionalIndexingKeyBetween } from '@toeverything/infra';
import { nanoid } from 'nanoid';

import {
  CANVAS_ROOT_ID,
  parseTrashedFolderData,
  TRASH_PARENT_ID,
  TRASHED_FOLDER_TYPE,
  type TrashedFolderData,
} from '../constants';
import { FolderReader } from './folder-reader';

export class FolderStore extends FolderReader {
  createLink(
    parentId: string,
    type: 'doc' | 'tag' | 'collection',
    nodeId: string,
    index: string
  ) {
    const parent = this.dbService.db.folders.get(parentId);
    if (parent === null || parent.type !== 'folder') {
      throw new Error('Parent folder not found');
    }

    this.dbService.db.folders.create({
      parentId,
      type,
      data: nodeId,
      index: index,
    });
  }

  renameNode(nodeId: string, name: string) {
    const node = this.dbService.db.folders.get(nodeId);
    if (node === null) {
      throw new Error('Node not found');
    }
    if (node.type !== 'folder') {
      throw new Error('Cannot rename non-folder node');
    }
    this.dbService.db.folders.update(nodeId, {
      data: name,
    });
  }

  createFolder(parentId: string | null, name: string, index: string) {
    if (parentId) {
      const parent = this.dbService.db.folders.get(parentId);
      if (parent === null || parent.type !== 'folder') {
        throw new Error('Parent folder not found');
      }
    }

    return this.dbService.db.folders.create({
      parentId: parentId,
      type: 'folder',
      data: name,
      index: index,
    }).id;
  }

  removeFolder(folderId: string) {
    const info = this.dbService.db.folders.get(folderId);
    if (info === null || info.type !== 'folder') {
      throw new Error('Folder not found');
    }
    const stack = [info];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) {
        continue;
      }
      if (current.type !== 'folder') {
        this.dbService.db.folders.delete(current.id);
      } else {
        const children = this.dbService.db.folders.find({
          parentId: current.id,
        });
        stack.push(...children);
        this.dbService.db.folders.delete(current.id);
      }
    }
  }

  removeLink(linkId: string) {
    const link = this.dbService.db.folders.get(linkId);
    if (link === null || link.type === 'folder') {
      throw new Error('Link not found');
    }
    this.dbService.db.folders.delete(linkId);
  }

  moveNode(nodeId: string, parentId: string | null, index: string) {
    const node = this.dbService.db.folders.get(nodeId);
    if (node === null) {
      throw new Error('Node not found');
    }

    if (parentId) {
      if (nodeId === parentId) {
        throw new Error('Cannot move a node to itself');
      }
      if (this.isAncestor(parentId, nodeId)) {
        throw new Error('Cannot move a node to its descendant');
      }
      const parent = this.dbService.db.folders.get(parentId);
      if (parent === null || parent.type !== 'folder') {
        throw new Error('Parent folder not found');
      }
    } else {
      if (node.type !== 'folder') {
        throw new Error('Root node can only have folders');
      }
    }
    this.dbService.db.folders.update(nodeId, {
      parentId,
      index,
    });
  }

  /**
   * Atlas: if the node hangs in a loop, puts the head of the loop where it is
   * shown, at the top level of its section. Moving or deleting another folder
   * of the loop would take the head along otherwise.
   */
  openLoop(nodeId: string, topLevelId: string | null) {
    const head = this.loopHead(nodeId);
    if (head) this.dbService.db.folders.update(head, { parentId: topLevelId });
  }

  /** Atlas: the Canvas section's top folder, created on first use. */
  ensureCanvasRoot(): string {
    if (!this.isFolder(CANVAS_ROOT_ID)) {
      this.dbService.db.folders.create({
        id: CANVAS_ROOT_ID,
        parentId: null,
        type: 'folder',
        data: 'Canvas',
        index: generateFractionalIndexingKeyBetween(null, null),
      });
    }
    return CANVAS_ROOT_ID;
  }

  /** `trashed-folder` records, newest first is up to the caller. */
  watchTrashedFolders() {
    return this.dbService.db.folders.find$({ parentId: TRASH_PARENT_ID });
  }

  /**
   * Move a folder (and everything under it) to Trash without losing its
   * structure. Returns the id of the `trashed-folder` record.
   */
  trashFolder(folderId: string, docIds: string[]) {
    const info = this.dbService.db.folders.get(folderId);
    if (info === null || info.type !== 'folder') {
      throw new Error('Folder not found');
    }
    const data: TrashedFolderData = {
      parentId: info.parentId ?? null,
      index: info.index,
      docIds,
      trashedAt: Date.now(),
      // Only the Canvas section shows folders that hang in a cycle.
      inCanvas:
        this.isAncestor(folderId, CANVAS_ROOT_ID) ||
        !this.isLive(folderId) ||
        undefined,
    };
    // Move the folder first, then create its wrapper: watchers of the Trash
    // list then see the wrapper with its folder already inside.
    const wrapperId = nanoid();
    this.dbService.db.folders.update(folderId, { parentId: wrapperId });
    this.dbService.db.folders.create({
      id: wrapperId,
      parentId: TRASH_PARENT_ID,
      type: TRASHED_FOLDER_TYPE,
      data: JSON.stringify(data),
      index: info.index,
    });
    return wrapperId;
  }

  /** The folder a `trashed-folder` record holds, or null if it is gone. */
  trashedFolderRoot(wrapperId: string) {
    return (
      this.dbService.db.folders
        .find({ parentId: wrapperId })
        .find(child => child.type === 'folder') ?? null
    );
  }

  /** True if the node sits inside the tree the sidebar shows. */
  private isLive(nodeId: string): boolean {
    const seen = new Set<string>();
    let current: string | null | undefined = nodeId;
    while (current) {
      if (seen.has(current)) return false;
      seen.add(current);
      const info = this.dbService.db.folders.get(current);
      if (info === null || info.type !== 'folder') return false;
      current = info.parentId;
    }
    return true;
  }

  /** True if the node sits inside a canvas folder that is in Trash. */
  isInTrashedCanvasFolder(nodeId: string): boolean {
    const seen = new Set<string>();
    let node = this.dbService.db.folders.get(nodeId);
    while (node?.parentId && !seen.has(node.id)) {
      if (node.parentId === TRASH_PARENT_ID) {
        return !!parseTrashedFolderData(node.data).inCanvas;
      }
      seen.add(node.id);
      node = this.dbService.db.folders.get(node.parentId);
    }
    return false;
  }

  /**
   * Put a trashed folder back where it was (or at the top level of its own
   * section when its old parent is gone or itself in Trash). Returns the docs
   * to restore.
   */
  restoreTrashedFolder(wrapperId: string): string[] {
    const wrapper = this.dbService.db.folders.get(wrapperId);
    if (wrapper === null || wrapper.type !== TRASHED_FOLDER_TYPE) {
      throw new Error('Trashed folder not found');
    }
    const data = parseTrashedFolderData(wrapper.data);
    const root = this.trashedFolderRoot(wrapperId);
    if (root) {
      const parentId =
        data.parentId && this.isLive(data.parentId)
          ? data.parentId
          : data.inCanvas
            ? this.ensureCanvasRoot()
            : null;
      this.dbService.db.folders.update(root.id, {
        parentId,
        index: data.index || wrapper.index,
      });
    }
    this.dbService.db.folders.delete(wrapperId);
    return data.docIds;
  }

  /**
   * Remove a trashed folder for good. Returns the docs that were inside, so
   * the caller can delete the ones still in Trash.
   */
  deleteTrashedFolder(wrapperId: string): string[] {
    const wrapper = this.dbService.db.folders.get(wrapperId);
    if (wrapper === null || wrapper.type !== TRASHED_FOLDER_TYPE) {
      throw new Error('Trashed folder not found');
    }
    const root = this.trashedFolderRoot(wrapperId);
    const docIds = root ? this.docIdsInFolder(root.id) : [];
    if (root) this.removeFolder(root.id);
    this.dbService.db.folders.delete(wrapperId);
    return docIds;
  }
}
