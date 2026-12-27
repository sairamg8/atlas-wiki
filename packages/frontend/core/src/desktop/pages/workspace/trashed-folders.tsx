import { IconButton, toast, useConfirmModal } from '@affine/component';
import { useBlockSuiteMetaHelper } from '@affine/core/components/hooks/affine/use-block-suite-meta-helper';
import { canvasCountLabel } from '@affine/core/components/hooks/affine/use-canvas-actions';
import { DocsService } from '@affine/core/modules/doc';
import {
  type FolderNode,
  OrganizeService,
  type TrashedFolder,
} from '@affine/core/modules/organize';
import { WorkbenchService } from '@affine/core/modules/workbench';
import {
  ArrowDownSmallIcon,
  ArrowRightSmallIcon,
  DeletePermanentlyIcon,
  EdgelessIcon,
  FolderIcon,
  PageIcon,
  ResetIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useState } from 'react';

import * as styles from './trashed-folders.css';

/**
 * Atlas: folders in Trash, each expandable to show what was inside (path
 * preserved). Restore puts the folder back where it was and takes its docs
 * out of Trash; Delete removes the folder and its trashed docs for good.
 */
export const TrashedFolders = ({ canManage }: { canManage: boolean }) => {
  const folderTree = useService(OrganizeService).folderTree;
  const folders = useLiveData(folderTree.trashedFolders$);
  if (folders.length === 0) return null;
  return (
    <section className={styles.section} data-testid="trashed-folders">
      <div className={styles.heading}>Folders</div>
      {folders.map(folder => (
        <TrashedFolderRow
          key={folder.id}
          folder={folder}
          canManage={canManage}
        />
      ))}
    </section>
  );
};

/** What the folder holds: "3 docs", or "3 canvases" for a canvas folder. */
const contentsLabel = (count: number, inCanvas?: boolean) =>
  inCanvas ? canvasCountLabel(count) : `${count} doc${count === 1 ? '' : 's'}`;

const TrashedFolderRow = ({
  folder,
  canManage,
}: {
  folder: TrashedFolder;
  canManage: boolean;
}) => {
  const folderTree = useService(OrganizeService).folderTree;
  const docsService = useService(DocsService);
  const { restoreFromTrash, permanentlyDeletePage } = useBlockSuiteMetaHelper();
  const { openConfirmModal } = useConfirmModal();
  const [open, setOpen] = useState(false);
  const name = folder.name || 'Untitled folder';
  const items = folder.inCanvas ? 'canvases' : 'docs';

  const restore = useCallback(() => {
    // Folder first (sync), then its docs; a doc that fails stays in Trash
    // and is still listed there, so nothing is lost.
    const docIds = folderTree.restoreTrashedFolder(folder.id);
    Promise.all(docIds.map(id => restoreFromTrash(id)))
      .then(() => toast(`Restored folder "${name}"`))
      .catch(err => {
        console.error(err);
        toast(`Restored folder "${name}", but some ${items} stayed in Trash`);
      });
  }, [folder.id, folderTree, items, name, restoreFromTrash]);

  const remove = useCallback(() => {
    const docIdsToDelete = () =>
      folderTree
        .docIdsOnlyIn(folder.id)
        .filter(id => docsService.list.doc$(id).value?.trash$.value);
    openConfirmModal({
      title: `Delete folder "${name}" permanently?`,
      description: folder.folder
        ? `The folder and ${contentsLabel(docIdsToDelete().length, folder.inCanvas)} in it will be deleted. This cannot be undone.`
        : `Only this entry will be deleted. Its ${items} stay in Trash.`,
      cancelText: 'Cancel',
      confirmText: 'Delete',
      confirmButtonOptions: { variant: 'error' },
      onConfirm: async () => {
        // Docs first: if one fails the folder stays, so it can be retried.
        await Promise.all(
          docIdsToDelete().map(id => Promise.resolve(permanentlyDeletePage(id)))
        );
        folderTree.deleteTrashedFolder(folder.id);
        toast(`Deleted folder "${name}"`);
      },
    });
  }, [
    docsService,
    folder,
    folderTree,
    items,
    name,
    openConfirmModal,
    permanentlyDeletePage,
  ]);

  return (
    <div className={styles.folder}>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.toggle}
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          data-testid="trashed-folder-toggle"
        >
          {open ? <ArrowDownSmallIcon /> : <ArrowRightSmallIcon />}
          <FolderIcon className={styles.icon} />
          <span className={styles.name}>{name}</span>
          <span className={styles.meta}>
            {contentsLabel(folder.docIds.length, folder.inCanvas)}
            {folder.trashedAt ? (
              <span className={styles.date}>
                {` · deleted ${new Date(folder.trashedAt).toLocaleString()}`}
              </span>
            ) : null}
          </span>
        </button>
        {canManage ? (
          <>
            <IconButton
              tooltip="Restore folder"
              icon={<ResetIcon />}
              // After the first click of a double click another folder is here.
              onClick={e => e.detail < 2 && restore()}
              data-testid="trashed-folder-restore"
            />
            <IconButton
              tooltip="Delete permanently"
              icon={<DeletePermanentlyIcon />}
              variant="danger"
              onClick={remove}
              data-testid="trashed-folder-delete"
            />
          </>
        ) : null}
      </div>
      {open ? (
        folder.folder ? (
          <FolderContents node={folder.folder} />
        ) : (
          <div className={styles.empty}>Folder data is missing.</div>
        )
      ) : null}
    </div>
  );
};

const FolderContents = ({ node }: { node: FolderNode }) => {
  const children = useLiveData(node.sortedChildren$);
  const visible = children.filter(child => {
    const type = child.type$.value;
    return type === 'folder' || type === 'doc';
  });
  if (visible.length === 0) {
    return <div className={styles.empty}>Empty folder</div>;
  }
  return (
    <div className={styles.children}>
      {visible.map(child =>
        child.type$.value === 'folder' ? (
          <SubFolder key={child.id} node={child} />
        ) : (
          <DocEntry key={child.id} docId={child.data$.value ?? ''} />
        )
      )}
    </div>
  );
};

const SubFolder = ({ node }: { node: FolderNode }) => {
  const [open, setOpen] = useState(false);
  const name = useLiveData(node.name$) || 'Untitled folder';
  return (
    <div>
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
      >
        {open ? <ArrowDownSmallIcon /> : <ArrowRightSmallIcon />}
        <FolderIcon className={styles.icon} />
        <span className={styles.name}>{name}</span>
      </button>
      {open ? <FolderContents node={node} /> : null}
    </div>
  );
};

const DocEntry = ({ docId }: { docId: string }) => {
  const docsService = useService(DocsService);
  const workbench = useService(WorkbenchService).workbench;
  const doc = useLiveData(docsService.list.doc$(docId));
  const title = useLiveData(doc?.title$);
  const Icon = useLiveData(doc?.isCanvas$) ? EdgelessIcon : PageIcon;
  if (!doc) return null; // permanently deleted elsewhere
  return (
    <button
      type="button"
      className={styles.doc}
      onClick={() => workbench.openDoc(docId)}
    >
      <Icon className={styles.icon} />
      <span className={styles.name}>{title || 'Untitled'}</span>
    </button>
  );
};
