import type { GDriveSpace } from './space';

/** A doc is compacted once this many of its update files are deletable. */
export const COMPACT_AT = 20;
/**
 * First sweep after the first sync has had time to fetch open docs (a
 * sweep downloads the heaviest docs first and would compete with it).
 */
const FIRST_SWEEP_MS = 3 * 60 * 1000;
const SWEEP_EVERY_MS = 5 * 60 * 1000;

/**
 * Keeps the Drive update folder small. Compaction (merge into this device's
 * snapshot, delete merged updates) used to run only when a device PULLED a
 * doc; the device that wrote the edits never pulls its own pushes, so a doc
 * edited on one machine grew one Drive file per edit, and every new device
 * had to download all of them before the doc could open.
 *
 * The sweep compacts, one doc at a time, every doc with at least COMPACT_AT
 * update files older than `graceMs` (only those can be deleted).
 */
export class DocCompactor {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(
    private readonly space: () => GDriveSpace | null,
    private readonly compact: (docId: string) => Promise<unknown>,
    private readonly graceMs: number
  ) {}

  start() {
    this.stop();
    this.timer = setTimeout(() => this.tick(), FIRST_SWEEP_MS);
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Docs whose deletable update files reach COMPACT_AT, most files first. */
  dueDocs(now = Date.now()): string[] {
    const space = this.space();
    if (!space?.ready) return [];
    const cutoff = now - this.graceMs;
    const counts = new Map<string, number>();
    for (const e of space.updates.values()) {
      const stamp = e.modifiedMs ?? e.ts;
      if (stamp <= cutoff) counts.set(e.docId, (counts.get(e.docId) ?? 0) + 1);
    }
    return [...counts]
      .filter(([, n]) => n >= COMPACT_AT)
      .sort((a, b) => b[1] - a[1])
      .map(([docId]) => docId);
  }

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      for (const docId of this.dueDocs()) {
        try {
          await this.compact(docId);
        } catch (error) {
          console.warn('Google Drive: compaction failed for', docId, error);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private tick() {
    this.sweep()
      .catch(() => {})
      .finally(() => {
        if (this.timer) {
          this.timer = setTimeout(() => this.tick(), SWEEP_EVERY_MS);
        }
      })
      .catch(() => {});
  }
}
