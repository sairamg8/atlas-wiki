import type { DocFileEntry } from './space';

/** Bounds in-memory Drive file cache across large workspaces. */
const MAX_BIN_CACHE_ENTRIES = 256;
const MAX_BIN_CACHE_BYTES = 32 * 1024 * 1024;

/** Cache each revision separately, including changes at the same logical clock. */
export function cacheKey(entry: DocFileEntry) {
  return `${entry.id}:${entry.ts}:${entry.modifiedMs ?? ''}`;
}

export function entryModifiedMs(entry: DocFileEntry) {
  return entry.modifiedMs ?? entry.ts;
}

/**
 * Downloaded Drive doc files, LRU-bounded by count and bytes, plus the
 * downloads in flight so concurrent readers of one file share one request.
 */
export class DocFileCache {
  private readonly bins = new Map<string, Uint8Array>();
  private bytes = 0;
  private readonly downloads = new Map<string, Promise<Uint8Array | null>>();

  has(entry: DocFileEntry) {
    return this.bins.has(cacheKey(entry));
  }

  get(key: string): Uint8Array | undefined {
    const val = this.bins.get(key);
    if (!val) return undefined;
    // Refresh insertion order for LRU eviction.
    this.bins.delete(key);
    this.bins.set(key, val);
    return val;
  }

  set(key: string, bin: Uint8Array) {
    if (bin.byteLength > MAX_BIN_CACHE_BYTES) return;
    const prev = this.bins.get(key);
    if (prev) {
      this.bytes -= prev.byteLength;
      this.bins.delete(key);
    }
    while (
      this.bins.size >= MAX_BIN_CACHE_ENTRIES ||
      this.bytes + bin.byteLength > MAX_BIN_CACHE_BYTES
    ) {
      const oldest = this.bins.entries().next().value as
        | [string, Uint8Array]
        | undefined;
      if (!oldest) break;
      this.bins.delete(oldest[0]);
      this.bytes -= oldest[1].byteLength;
    }
    this.bins.set(key, bin);
    this.bytes += bin.byteLength;
  }

  delete(key: string) {
    const prev = this.bins.get(key);
    if (!prev) return;
    this.bytes -= prev.byteLength;
    this.bins.delete(key);
  }

  clear() {
    this.bins.clear();
    this.bytes = 0;
  }

  /** Cached bytes, a shared in-flight download, or a new `download()`. */
  read(
    entry: DocFileEntry,
    download: () => Promise<Uint8Array | null>
  ): Promise<Uint8Array | null> {
    const key = cacheKey(entry);
    const cached = this.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.downloads.get(key);
    if (pending) return pending;
    const started = download()
      .then(bin => {
        // Leave missing entries indexed until a full refresh. A speculative
        // 404 must not hide a concurrent compaction from the foreground read.
        if (bin) this.set(key, bin);
        return bin;
      })
      .finally(() => this.downloads.delete(key));
    this.downloads.set(key, started);
    return started;
  }
}
