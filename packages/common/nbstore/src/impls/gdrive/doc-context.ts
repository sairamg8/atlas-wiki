import type { GDriveConnection } from './connection';
import type { DocFileCache } from './doc-file-cache';
import type { DocFileEntry, GDriveSpace } from './space';

/** Downloads at once when a doc has many files (first sync of a device). */
export const DOWNLOAD_CONCURRENCY = 8;

/**
 * Update files are deleted after compaction only when older than this, so a
 * device that listed them a moment ago can still download them.
 */
export const MERGED_UPDATE_GRACE_MS = 10 * 60 * 1000;

/**
 * What the Drive doc helpers (reads, uploads, deletes, prefetch) need from
 * GDriveDocStorage. `space` is read on every access: it changes on reconnect.
 */
export interface DriveDocContext {
  readonly connection: GDriveConnection;
  readonly space: GDriveSpace;
  readonly files: DocFileCache;
  read(entry: DocFileEntry): Promise<Uint8Array | null>;
  /** Lamport timestamp for a new file of `docId` (see GDriveDocStorage). */
  nextTs(docId: string): number;
}
