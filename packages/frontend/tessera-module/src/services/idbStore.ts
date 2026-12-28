/**
 * Async IndexedDB persistence layer (`tessera_db_v1`) for snapshots & sync state,
 * removing the 5MB synchronous localStorage bottleneck while preserving instant localStorage fallback.
 */
const DB_NAME = 'tessera_db_v1';
const DB_VERSION = 2;
const STORE_KV = 'kv';
const STORE_BLOBS = 'action_blobs';

let dbPromise: Promise<IDBDatabase | null> | null = null;
let openError: string | null = null;
/** Keys whose last read failed: they may hold something newer than any other copy. */
const readErrors = new Map<string, string>();

/** Why the last read of `key` failed, or null when it worked. */
export function idbReadError(key: string): string | null {
  return readErrors.get(key) ?? null;
}
const writeQueues = new Map<string, Promise<boolean>>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        openError = null;
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        openError = String(req.error);
        resolve(null);
      };
      req.onblocked = () => {
        dbPromise = null;
        openError = 'The database is blocked by another window';
        resolve(null);
      };
    } catch (error) {
      dbPromise = null;
      openError = String(error);
      resolve(null);
    }
  });
  return dbPromise;
}

export async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) {
    if (openError) readErrors.set(key, openError);
    return null;
  }
  return new Promise(resolve => {
    const fail = (error: unknown) => {
      readErrors.set(key, String(error));
      resolve(null);
    };
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => {
        readErrors.delete(key);
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => fail(req.error);
      tx.onabort = () => fail(tx.error);
    } catch (error) {
      fail(error);
    }
  });
}

export function idbSet<T>(key: string, value: T): Promise<boolean> {
  const prev = writeQueues.get(key) ?? Promise.resolve(true);
  const next = prev
    .catch(() => false)
    .then(async () => {
      const db = await openDb();
      if (!db) return false;
      return new Promise<boolean>(resolve => {
        try {
          const tx = db.transaction(STORE_KV, 'readwrite');
          tx.objectStore(STORE_KV).put(value, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    });
  writeQueues.set(key, next);
  void next.finally(() => {
    if (writeQueues.get(key) === next) {
      writeQueues.delete(key);
    }
  });
  return next;
}

/**
 * Reads `keys` and stores what `change` returns for them, as one step: no other
 * tab can write in between. False when nothing was stored.
 */
export async function idbChange(
  keys: string[],
  change: (values: unknown[]) => Record<string, unknown>
): Promise<boolean> {
  // Else it could read what an older write of this tab is about to replace.
  await idbWritesDone();
  const db = await openDb();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      const reads = keys.map(key => store.get(key));
      // Requests finish in the order they were made.
      reads[reads.length - 1]!.onsuccess = () => {
        const next = change(reads.map(read => read.result as unknown));
        for (const [key, value] of Object.entries(next)) store.put(value, key);
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/** Resolves once every write this window has started is done. */
export async function idbWritesDone(): Promise<void> {
  await Promise.all(writeQueues.values());
}

export function getIdbWriteQueueSize(): number {
  return writeQueues.size;
}

export async function idbBlobKeys(): Promise<Set<IDBValidKey>> {
  const db = await openDb();
  if (!db) throw new Error('Attachment storage unavailable');
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const req = tx.objectStore(STORE_BLOBS).getAllKeys();
    req.onsuccess = () => resolve(new Set(req.result));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Could not read attachment keys'));
  });
}

export async function idbGetBlob(blobHash: string): Promise<string | null> {
  if (!blobHash) return null;
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(blobHash);
      req.onsuccess = () =>
        resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function idbSaveBlob(
  blobHash: string,
  dataUrl: string
): Promise<boolean> {
  if (!blobHash || !dataUrl) return Promise.resolve(false);
  const queueKey = `blob:${blobHash}`;
  const prev = writeQueues.get(queueKey) ?? Promise.resolve(true);
  const next = prev
    .catch(() => false)
    .then(async () => {
      const db = await openDb();
      if (!db) return false;
      return new Promise<boolean>(resolve => {
        try {
          const tx = db.transaction(STORE_BLOBS, 'readwrite');
          tx.objectStore(STORE_BLOBS).put(dataUrl, blobHash);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    });
  writeQueues.set(queueKey, next);
  void next.finally(() => {
    if (writeQueues.get(queueKey) === next) {
      writeQueues.delete(queueKey);
    }
  });
  return next;
}
