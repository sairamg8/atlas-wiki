import {
  generateFractionalIndexingKeyBetween,
  LiveData,
  Service,
} from '@toeverything/infra';
import { isEqual } from 'lodash-es';
import { combineLatest, distinctUntilChanged, map } from 'rxjs';

import type { DocRecord, DocsService } from '../../doc';
import { CANVAS_ROOT_ID } from '../../organize/constants';
import type { FolderStore } from '../../organize/stores/folder';
import {
  buildCanvasTree,
  type CanvasFolder,
  canvasFolderPath,
  canvasIdsIn,
  emptyCanvasTree,
  findCanvas,
  sortRows,
} from '../tree';

/** Where a moved item lands among its new siblings. */
export interface CanvasPosition {
  at: 'before' | 'after';
  /** Row id of the sibling; without it, the start or end of the folder. */
  nodeId?: string | null;
}

const AT_START: CanvasPosition = { at: 'before' };

/**
 * Atlas: the Canvas section. A canvas is a doc flagged `isCanvas` that only
 * opens as edgeless and stays out of the docs lists. Its folders live in the
 * `folders` table under CANVAS_ROOT_ID, so both sync like everything else.
 * `null` as a folder id means the top level.
 */
export class CanvasService extends Service {
  constructor(
    private readonly docsService: DocsService,
    private readonly folderStore: FolderStore
  ) {
    super();
  }

  /** Canvases that are not in Trash, newest first. */
  readonly canvasIds$ = LiveData.from<string[]>(
    combineLatest([
      this.docsService.propertyValues$('isCanvas'),
      this.docsService.allNonTrashDocIds$(),
    ]).pipe(
      map(([flags, docIds]) => docIds.filter(id => !!flags.get(id)).reverse()),
      distinctUntilChanged(isEqual)
    ),
    []
  );

  readonly tree$ = LiveData.from<CanvasFolder>(
    combineLatest([this.folderStore.watchAllNodes(), this.canvasIds$]).pipe(
      map(([rows, canvasIds]) => buildCanvasTree(rows, canvasIds))
    ),
    emptyCanvasTree()
  );

  readonly isLoading$ = LiveData.from<boolean>(
    this.folderStore.watchIsLoading(),
    false
  );

  isCanvas(docId: string): boolean {
    return this.docsService.list.doc$(docId).value?.isCanvas$.value ?? false;
  }

  createCanvas(
    options: { title?: string; folderId?: string | null } = {}
  ): DocRecord {
    const doc = this.docsService.createDoc({
      isCanvas: true,
      primaryMode: 'edgeless',
      title: options.title,
    });
    this.moveCanvas(doc.id, options.folderId ?? null);
    return doc;
  }

  /** Turns an imported doc into a canvas, at the top of the Canvas section. */
  addCanvas(docId: string) {
    const doc = this.docsService.list.doc$(docId).value;
    if (!doc) return;
    doc.setProperty('isCanvas', true);
    doc.setPrimaryMode('edgeless');
    this.moveCanvas(docId, null);
  }

  /** Copies a canvas into the same folder, right after the original. */
  async duplicateCanvas(docId: string): Promise<string> {
    const source = findCanvas(this.tree$.value, docId);
    const copy = this.docsService.createDoc({
      isCanvas: true,
      primaryMode: 'edgeless',
    });
    this.moveCanvas(copy.id, source?.folder.id ?? null, {
      at: 'after',
      nodeId: source?.item.nodeId,
    });
    await this.docsService.duplicate(docId, copy.id);
    // Copies get a number after the title, which leaves "(1)" for an untitled one.
    if (!this.docsService.list.doc$(docId).value?.title$.value) {
      await this.docsService.changeDocTitle(copy.id, '');
    }
    return copy.id;
  }

  createFolder(name: string, parentId: string | null = null): string {
    const parent = this.resolveFolder(parentId);
    return this.folderStore.createFolder(
      parent,
      name,
      this.indexAt(parent, AT_START)
    );
  }

  /** Keeps the old name when the new one is blank. */
  renameFolder(folderId: string, name: string) {
    if (name.trim()) this.folderStore.renameNode(folderId, name.trim());
  }

  moveCanvas(
    docId: string,
    folderId: string | null,
    position: CanvasPosition = AT_START
  ) {
    const parent = this.resolveFolder(folderId);
    // Two devices can each file the same canvas; one link stays, or the
    // canvas could jump to the other folder later.
    const links = this.folderStore.linksTo(docId);
    const [link, ...extra] = links.filter(row => this.isInCanvas(row));
    // A loop of folders is only shown while it holds a canvas, so open it.
    if (link) this.openLoop(link.id);
    extra.forEach(row => this.openLoop(row.id));
    const index = this.indexAt(parent, position);
    if (link) this.folderStore.moveNode(link.id, parent, index);
    else this.folderStore.createLink(parent, 'doc', docId, index);
    // Nor may a folder in Trash take it back when it is restored.
    links
      .filter(row => this.folderStore.isInTrashedCanvasFolder(row.id))
      .concat(extra)
      .forEach(row => this.folderStore.removeLink(row.id));
  }

  /** Moves canvases to the start of a folder, in the order they have now. */
  moveCanvases(docIds: string[], folderId: string | null) {
    canvasIdsIn(this.tree$.value)
      .filter(id => docIds.includes(id))
      .reverse()
      .forEach(id => this.moveCanvas(id, folderId));
  }

  /** False when it would put a folder inside itself. */
  canMoveFolder(folderId: string, parentId: string | null): boolean {
    const parent = parentId ?? CANVAS_ROOT_ID;
    return (
      folderId !== parent && !this.folderStore.isAncestor(parent, folderId)
    );
  }

  moveFolder(
    folderId: string,
    parentId: string | null,
    position: CanvasPosition = AT_START
  ) {
    if (!this.canMoveFolder(folderId, parentId)) return;
    const parent = this.resolveFolder(parentId);
    this.openLoop(folderId);
    this.folderStore.moveNode(folderId, parent, this.indexAt(parent, position));
  }

  /**
   * Moves a folder to Trash with its subfolders and canvases. Trash lists it
   * as one folder; Restore puts it back and takes those canvases with it.
   */
  async trashFolder(folderId: string): Promise<void> {
    // What the tree shows there, not every link: an older app version can put
    // docs in this folder, and a stray second link can point to a canvas that
    // another folder shows.
    const folder = canvasFolderPath(this.tree$.value, folderId)?.at(-1);
    if (!folder) return;
    const docIds = canvasIdsIn(folder);
    // Canvases first: if one fails the folder stays, so nothing is lost.
    await Promise.all(
      docIds.map(id =>
        Promise.resolve(this.docsService.list.doc$(id).value?.moveToTrash())
      )
    );
    this.openLoop(folderId);
    this.folderStore.trashFolder(folderId, docIds);
  }

  /** False for a link in the docs' Folders or in Trash. */
  private isInCanvas(link: { id: string; parentId?: string | null }): boolean {
    if (canvasFolderPath(this.tree$.value, link.parentId ?? '')) return true;
    const head = this.folderStore.loopHead(link.id);
    return head !== null && this.folderStore.isCanvasLoop(head);
  }

  private openLoop(nodeId: string) {
    this.folderStore.openLoop(nodeId, this.folderStore.ensureCanvasRoot());
  }

  /** The folder's row id; the top level when it is null or already gone. */
  private resolveFolder(folderId: string | null): string {
    return folderId && this.folderStore.isFolder(folderId)
      ? folderId
      : this.folderStore.ensureCanvasRoot();
  }

  private indexAt(parentId: string, { at, nodeId }: CanvasPosition): string {
    const siblings = sortRows(this.folderStore.childrenOf(parentId));
    const target = siblings.findIndex(row => row.id === nodeId);
    const next =
      target < 0
        ? at === 'before'
          ? 0
          : siblings.length
        : at === 'before'
          ? target
          : target + 1;
    return generateFractionalIndexingKeyBetween(
      siblings[next - 1]?.index ?? null,
      siblings[next]?.index ?? null
    );
  }
}
