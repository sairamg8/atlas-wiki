import { ensureAtlasDriveFolderId, type DriveFetch } from '../drive.ts';

let cachedAccountKey = 'default';
let cachedFolderId: string | null = null;
let cachedAt = 0;
let cacheGeneration = 0;
let inFlightLookup: Promise<string | null> | null = null;

const FOLDER_CACHE_TTL_MS = 10 * 60_000;

export function getCachedAtlasDriveFolderId(
  accountKey = 'default'
): string | null {
  if (!cachedFolderId || cachedAccountKey !== accountKey) return null;
  if (Date.now() - cachedAt > FOLDER_CACHE_TTL_MS) return null;
  return cachedFolderId;
}

export function invalidateAtlasDriveFolderCache(): void {
  cacheGeneration++;
  cachedFolderId = null;
  cachedAt = 0;
  inFlightLookup = null;
}

/**
 * Single-flight shared resolver for the `"Atlas Wiki Sync"` Google Drive folder ID.
 * Prevents concurrent Action & Knowledge syncs from racing to create duplicate folders.
 */
export async function resolveAtlasDriveFolderId(
  authedFetch: DriveFetch,
  accountKey = 'default'
): Promise<string | null> {
  if (cachedAccountKey !== accountKey) {
    invalidateAtlasDriveFolderCache();
    cachedAccountKey = accountKey;
  }
  const hit = getCachedAtlasDriveFolderId(accountKey);
  if (hit) return hit;

  if (inFlightLookup) return inFlightLookup;

  const gen = cacheGeneration;
  const pending = ensureAtlasDriveFolderId(authedFetch)
    .then(id => {
      if (id && gen === cacheGeneration && cachedAccountKey === accountKey) {
        cachedFolderId = id;
        cachedAt = Date.now();
      }
      return id;
    })
    .finally(() => {
      if (inFlightLookup === pending) {
        inFlightLookup = null;
      }
    });
  inFlightLookup = pending;

  return pending;
}
