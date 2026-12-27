import { type DriveFile } from './drive-client';

/**
 * Drive layout of one workspace (all folders created by the app, `drive.file` scope):
 *
 *   Atlas Wiki Sync/<workspaceId>/updates/    one file per pushed Yjs update
 *   Atlas Wiki Sync/<workspaceId>/snapshots/  one merged snapshot per doc per device (or doc tombstone)
 *   Atlas Wiki Sync/<workspaceId>/blobs/      one file per blob, named by its key
 *
 * Per-device snapshots make compaction safe: a device only overwrites its own
 * snapshot, so two devices compacting at once can never drop each other's edits.
 * A doc = merge(all snapshots of the doc) + merge(remaining updates).
 */
export interface DocFileEntry {
  id: string;
  size?: number;
  docId: string;
  ts: number;
  dev: string;
  modifiedMs?: number;
  deleted?: boolean;
}

export interface BlobFileEntry {
  id: string;
  key: string;
  mime: string;
  size: number;
  createdAt: Date;
  /** When a device last added the blob, counting every copy of it. */
  addedAt: Date;
}

/**
 * A device that adds a blob again finds the file on Drive and only notes the
 * time there (`added`), so that a delete from before that spares the file.
 */
export function blobAddedAt(file: DriveFile) {
  const created = Date.parse(file.createdTime ?? '') || 0;
  return new Date(Math.max(created, Number(file.appProperties?.added) || 0));
}

export interface SpaceFolders {
  root: string;
  workspace: string;
  updates: string;
  snapshots: string;
  blobs: string;
}

export type SpaceChange = { kind: 'update' | 'snapshot'; entry: DocFileEntry };

/** Every N polls the index is rebuilt from a full listing to drop deleted files. */
export const FULL_REFRESH_EVERY = 10;
/** Throttle periodic folder re-verification so active polling stays light. */
export const RESOLVE_FOLDERS_EVERY_MS = 60_000;
/** Drive timestamps and local clocks may differ; re-read a margin on each poll. */
export const POLL_OVERLAP_MS = 2 * 60 * 1000;

export function toDocEntry(file: DriveFile): DocFileEntry | null {
  const p = file.appProperties;
  if (!p?.doc || !p.ts || !p.dev) return null;
  const ts = Number(p.ts);
  if (!Number.isFinite(ts)) return null;
  const modifiedMs = Date.parse(file.modifiedTime ?? '');
  return {
    id: file.id,
    size: file.size === undefined ? undefined : Number(file.size),
    docId: p.doc,
    ts,
    dev: p.dev,
    ...(Number.isFinite(modifiedMs) ? { modifiedMs } : {}),
    ...(p.del === '1' ? { deleted: true } : {}),
  };
}

// Keep file-id lookup for polling and a per-doc index for reads and edits.
// Scanning the entire listing for each doc makes first sync quadratic.
export class DocFileIndex extends Map<string, DocFileEntry> {
  private readonly byDoc = new Map<string, Map<string, DocFileEntry>>();

  override set(id: string, entry: DocFileEntry) {
    const old = this.get(id);
    if (old && old.docId !== entry.docId) this.delete(id);
    let files = this.byDoc.get(entry.docId);
    if (!files) {
      files = new Map();
      this.byDoc.set(entry.docId, files);
    }
    files.set(id, entry);
    return super.set(id, entry);
  }

  override delete(id: string) {
    const old = this.get(id);
    if (!old) return false;
    const files = this.byDoc.get(old.docId);
    if (files) {
      files.delete(id);
      if (!files.size) this.byDoc.delete(old.docId);
    }
    return super.delete(id);
  }

  override clear() {
    this.byDoc.clear();
    super.clear();
  }

  forDoc(id: string) {
    return this.byDoc.get(id)?.values() ?? [];
  }
}
