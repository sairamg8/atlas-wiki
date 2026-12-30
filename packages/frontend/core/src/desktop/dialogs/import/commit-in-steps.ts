import type {
  ImportBatch,
  ImportCommitResult,
} from '@blocksuite/affine/widgets/linked-doc';

import type { ImportCommitService } from './commit-service';

const DOCS_PER_STEP = 20;

/**
 * Writes a whole import in steps, so that the window can show how far it is
 * and "Cancel" is heard in between.
 */
export async function commitInSteps(
  { docs, blobs, folders, icons, tags, warnings, ...rest }: ImportBatch,
  commitService: Pick<ImportCommitService, 'commitBatch'>,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: { completed: number; total: number }) => void;
  } = {}
): Promise<ImportCommitResult> {
  const result: ImportCommitResult = { docIds: [], warnings: [] };
  let completed = 0;
  do {
    // Lets the window draw, and a click on "Cancel" arrive.
    await new Promise(resolve => setTimeout(resolve));
    if (options.signal?.aborted) {
      throw new DOMException('Import cancelled', 'AbortError');
    }
    options.onProgress?.({ completed, total: docs.length });
    const step = docs.slice(completed, completed + DOCS_PER_STEP);
    const first = completed === 0;
    completed += step.length;
    const done = completed === docs.length;
    const committed = await commitService.commitBatch({
      ...rest,
      docs: step,
      blobs: first ? blobs : [],
      ...(done ? { folders, icons, tags, warnings } : {}),
      done,
    });
    result.docIds.push(...committed.docIds);
    result.warnings.push(...committed.warnings);
    result.entryId = committed.entryId;
    result.isWorkspaceFile = committed.isWorkspaceFile;
    result.rootFolderId = committed.rootFolderId;
  } while (completed < docs.length);
  return result;
}
