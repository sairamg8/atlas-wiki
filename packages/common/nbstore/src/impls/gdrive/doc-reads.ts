import type { DocRecord } from '../../storage';
import { DOWNLOAD_CONCURRENCY, type DriveDocContext } from './doc-context';
import { entryModifiedMs } from './doc-file-cache';
import type { DocFileEntry } from './space';
import { mapLimit } from './util';

type Merge = (bins: Uint8Array[]) => Promise<Uint8Array>;

// Overlap network waits across docs while the peer still applies and
// checkpoints each doc in order. Foreground reads share these promises.
export function prefetchDocFiles(
  ctx: DriveDocContext,
  ids: string[],
  signal: AbortSignal,
  onReady?: (docId: string) => void
) {
  const space = ctx.space;
  const remaining = new Map<string, number>();
  const files = ids.flatMap(id => {
    const entries = [
      ...space.entriesForDoc(space.snapshots, id),
      ...space.entriesForDoc(space.updates, id),
    ];
    if (entries.length) remaining.set(id, entries.length);
    else onReady?.(id);
    return entries;
  });
  space.downloads.plan(files.filter(file => !ctx.files.has(file)));
  let next = 0;
  const worker = async () => {
    while (
      next < files.length &&
      !signal.aborted &&
      ctx.connection.status === 'connected' &&
      ctx.space === space
    ) {
      const entry = files[next++];
      // One failed speculative read must not strand the rest of the queue.
      // The normal pull retries the file and verifies the complete merge.
      await ctx.read(entry).catch(() => null);
      const left = (remaining.get(entry.docId) ?? 1) - 1;
      remaining.set(entry.docId, left);
      if (left === 0 && !signal.aborted) onReady?.(entry.docId);
    }
  };
  // Leave bandwidth for edits and newly opened docs. The foreground
  // read handles errors and retries with the usual sync policy.
  for (let i = 0; i < Math.min(4, files.length); i++) {
    void worker().catch(() => {});
  }
}

// A foreground pull only needs the merged bytes. Leave uploads and
// deletion of old update files to DocCompactor's locked getDoc path.
export async function readMergedDoc(
  ctx: DriveDocContext,
  docId: string,
  merge: Merge
): Promise<DocRecord | null> {
  const space = ctx.space;
  if (space.isDocDeleted(docId)) return null;
  for (let attempt = 0; ; attempt++) {
    const entries = [
      ...space.entriesForDoc(space.snapshots, docId),
      ...space.entriesForDoc(space.updates, docId),
    ];
    if (!entries.length) return null;
    const bins = await mapLimit(entries, DOWNLOAD_CONCURRENCY, e =>
      ctx.read(e)
    );
    const available = bins.filter(bin => bin !== null);
    if (available.length === entries.length) {
      const ts = entries.reduce(
        (max, e) => Math.max(max, entryModifiedMs(e)),
        0
      );
      return {
        docId,
        timestamp: new Date(ts),
        bin: await merge(available),
      };
    }
    // A concurrent compaction replaced files. Never checkpoint a partial
    // merge. Re-list the snapshots even if the old update is outside the poll window.
    if (attempt > 0)
      throw Object.assign(
        new Error('Drive files changed while reading a document'),
        { name: 'DOC_DOWNLOAD_FAILED' }
      );
    await space.refresh(true);
  }
}

/** All device snapshots of a doc merged into one record. */
export async function readSnapshotRecord(
  ctx: DriveDocContext,
  docId: string,
  merge: Merge
): Promise<DocRecord | null> {
  const entries = ctx.space.entriesForDoc(ctx.space.snapshots, docId);
  const read = await mapLimit(entries, DOWNLOAD_CONCURRENCY, e => ctx.read(e));
  const bins: Uint8Array[] = [];
  let ts = 0;
  entries.forEach((entry, i) => {
    const bin = read[i];
    if (!bin) return;
    bins.push(bin);
    ts = Math.max(ts, entry.ts);
  });
  if (!bins.length) return null;
  const bin = bins.length === 1 ? bins[0] : await merge(bins);
  return { docId, bin, timestamp: new Date(ts) };
}

/** Every update file of a doc, each remembered against its Drive file. */
export async function readUpdateRecords(
  ctx: DriveDocContext,
  docId: string,
  remember: (record: DocRecord, entry: DocFileEntry) => void
): Promise<DocRecord[]> {
  const entries = ctx.space.entriesForDoc(ctx.space.updates, docId);
  const read = await mapLimit(entries, DOWNLOAD_CONCURRENCY, e => ctx.read(e));
  const records: DocRecord[] = [];
  entries.forEach((entry, i) => {
    const bin = read[i];
    if (!bin) return;
    const record: DocRecord = { docId, bin, timestamp: new Date(entry.ts) };
    remember(record, entry);
    records.push(record);
  });
  return records;
}

/**
 * Split a doc's downloaded files into its merged device snapshot and its
 * update records (each remembered against its Drive file). `bins` holds the
 * snapshot files' bytes first, then the update files', all present.
 */
export async function buildDocRecords(
  docId: string,
  snapshotEntries: DocFileEntry[],
  updateEntries: DocFileEntry[],
  bins: Uint8Array[],
  merge: Merge,
  remember: (record: DocRecord, entry: DocFileEntry) => void
): Promise<{ snapshot: DocRecord | null; updateRecords: DocRecord[] }> {
  const snapshotBins = bins.slice(0, snapshotEntries.length);
  const updateBins = bins.slice(snapshotEntries.length);

  let snapshot: DocRecord | null = null;
  if (snapshotBins.length > 0) {
    const snapTs = snapshotEntries.reduce((max, e) => Math.max(max, e.ts), 0);
    const snapBin =
      snapshotBins.length === 1 ? snapshotBins[0] : await merge(snapshotBins);
    snapshot = { docId, bin: snapBin, timestamp: new Date(snapTs) };
  }

  const updateRecords: DocRecord[] = updateEntries.map((entry, i) => {
    const record: DocRecord = {
      docId,
      bin: updateBins[i],
      timestamp: new Date(entry.ts),
    };
    remember(record, entry);
    return record;
  });
  return { snapshot, updateRecords };
}
