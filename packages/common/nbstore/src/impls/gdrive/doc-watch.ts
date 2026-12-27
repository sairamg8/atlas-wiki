import type { DocRecord } from '../../storage';
import type { DriveDocContext } from './doc-context';
import type { DriveDocDeletes } from './doc-deletes';
import { entryModifiedMs } from './doc-file-cache';
import type { GDriveSpace } from './space';

/**
 * Turn a connected space's Drive changes into storage events: each new file
 * of a live doc is read and handed to `emitUpdate`, each remote delete goes
 * to the delete listeners. Returns the function that stops both.
 */
export function watchRemoteChanges(
  ctx: DriveDocContext,
  space: GDriveSpace,
  deletes: DriveDocDeletes,
  emitUpdate: (update: DocRecord) => void
): () => void {
  const offChange = space.onChange(async ({ entry }) => {
    if (space.isDocDeleted(entry.docId)) return;
    const bin = await ctx.read(entry);
    if (!bin) {
      // File vanished (likely compacted): force a full refresh next poll so
      // the replacement snapshot is picked up instead of skipping silently.
      space.requestFullRefresh();
      return;
    }
    if (space.isDocDeleted(entry.docId)) return;
    emitUpdate({
      docId: entry.docId,
      bin,
      timestamp: new Date(entryModifiedMs(entry)),
    });
  });
  const offDocDelete = space.onDocDeleted(docId => deletes.notifyRemote(docId));
  return () => {
    offChange();
    offDocDelete();
  };
}
