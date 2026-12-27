import { idbSet } from './idbStore.ts';

/**
 * Every save goes to IndexedDB, and to localStorage while it fits (about 5 MB). When localStorage
 * refuses one, its old copy stays behind and other tabs get no `storage` event for the save. A small
 * mark tells them, and the next start, that only IndexedDB has the current value.
 */

export interface SaveResult {
  /** False when localStorage refused the value. */
  ok: boolean;
  quotaExceeded?: boolean;
  idbPromise: Promise<boolean>;
}

/** Refused saves whose IndexedDB write is still running. */
const refused = new Map<string, Promise<boolean>>();

export const idbOnlyMark = (key: string) => `${key}_idb_only`;

/** True when the localStorage copy is older than the one in IndexedDB. */
export function isIdbOnly(key: string): boolean {
  try {
    return refused.has(key) || localStorage.getItem(idbOnlyMark(key)) !== null;
  } catch {
    return false;
  }
}

function markIdbOnly(key: string, saved: Promise<boolean>): void {
  refused.set(key, saved);
  // Only after the IndexedDB write: the mark makes other tabs read it.
  void saved.then(ok => {
    if (refused.get(key) !== saved) return;
    refused.delete(key);
    if (!ok) return;
    // A new value each time, or other tabs would get no event.
    const mark = `${Date.now()}_${Math.random()}`;
    try {
      localStorage.setItem(idbOnlyMark(key), mark);
    } catch {
      try {
        // No room for the mark either: the old copy is of no use any more.
        localStorage.removeItem(key);
        localStorage.setItem(idbOnlyMark(key), mark);
      } catch {
        // No localStorage at all: IndexedDB is the only copy anyway.
      }
    }
  });
}

/** Saves `idbValue` in IndexedDB and `localValue` in localStorage; null keeps it out of there. */
export function saveToBoth(
  key: string,
  idbValue: unknown,
  localValue: unknown
): SaveResult {
  const idbPromise = idbSet(key, idbValue);
  try {
    if (localValue !== null) {
      localStorage.setItem(key, JSON.stringify(localValue));
      localStorage.removeItem(idbOnlyMark(key));
      refused.delete(key);
      return { ok: true, idbPromise };
    }
    markIdbOnly(key, idbPromise);
    return { ok: false, idbPromise };
  } catch (err) {
    markIdbOnly(key, idbPromise);
    const quotaExceeded =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.code === 22 ||
        err.code === 1014);
    return { ok: false, quotaExceeded, idbPromise };
  }
}
