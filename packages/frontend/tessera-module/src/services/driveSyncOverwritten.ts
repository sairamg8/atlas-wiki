import type { TesseraSnapshot } from '@tessera/core';

import { createLocalId } from './createLocalId.ts';
import { idbGet, idbSet } from './idbStore.ts';

/** How many of its last uploads the Todos file names. */
const NAMED = 100;

/** The uploads that each snapshot from Drive is made of, the newest one last. */
const uploadsIn = new WeakMap<TesseraSnapshot, string[]>();

interface LastUpload {
  fileId: string;
  upload: string;
  /** The newest upload that `before` names. */
  previous?: string;
  before: TesseraSnapshot;
}
/**
 * The last upload of this device, and what Drive held right before it. Also in IndexedDB: the page
 * can end before it sees that another device overwrote it. Undefined: not read from there yet.
 */
let last: LastUpload | null | undefined;
const LAST_KEY = 'tessera_last_upload_v1';

/** Call it before {@link baseBeforeOverwrite}. */
export async function loadLastUpload() {
  if (last !== undefined) return;
  const saved = await idbGet<LastUpload>(LAST_KEY);
  if (last === undefined) last = saved;
}

export function readUploads(remote: TesseraSnapshot, raw: unknown) {
  const { uploads } = raw as { uploads?: unknown };
  if (Array.isArray(uploads)) uploadsIn.set(remote, uploads.map(String));
}

/** The names for the next version of the file; the last one is new. */
export function nameUpload(remote: TesseraSnapshot | null): string[] {
  const earlier = (remote && uploadsIn.get(remote)) ?? [];
  return [...earlier, createLocalId('up')].slice(-NAMED);
}

export function rememberUpload(
  fileId: string | null,
  uploads: string[],
  before: TesseraSnapshot | null
) {
  const upload = uploads.at(-1);
  last =
    fileId && upload && before
      ? { fileId, upload, previous: uploadsIn.get(before)?.at(-1), before }
      : null;
  void idbSet(LAST_KEY, last);
}

/**
 * Two devices that upload in the same second overwrite each other, because Drive cannot refuse the
 * second one. Then the file does not name the last upload of this device. The merge has to start
 * from what both devices began with: otherwise what the file lacks looks like a new edit.
 */
export function baseBeforeOverwrite(
  base: TesseraSnapshot,
  remote: TesseraSnapshot,
  fileId: string | null
): TesseraSnapshot {
  if (!last || last.fileId !== fileId) return base;
  const { upload, previous, before } = last;
  const uploads = uploadsIn.get(remote);
  if (uploads?.includes(upload)) return base;
  // A full list may have dropped the name, but never before those of earlier uploads.
  if (
    uploads &&
    (uploads.length < NAMED || (previous && uploads.includes(previous)))
  )
    return before;
  // An older version of the app names no uploads: a todo that is older than this device left it.
  const onDrive = new Map(remote.items.map(item => [item.id, item]));
  const earlier = new Map(before.items.map(item => [item.id, item]));
  const items = base.items.map(item => {
    const now = onDrive.get(item.id);
    const overwritten = now && now.updatedAt < item.updatedAt;
    return (overwritten && earlier.get(item.id)) || item;
  });
  return { ...base, items };
}
