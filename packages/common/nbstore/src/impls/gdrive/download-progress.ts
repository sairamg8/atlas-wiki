import { BehaviorSubject } from 'rxjs';

import type { DownloadProgress } from '../../storage';
import type { DriveClient } from './drive-client';

type File = { id: string; size?: number; modifiedMs?: number; ts?: number };

function revision(file: File) {
  return `${file.id}:${file.ts ?? ''}:${file.modifiedMs ?? ''}`;
}

/** Shared by the document and attachment stores of one Drive connection. */
export class DriveDownloads {
  readonly progress$ = new BehaviorSubject<DownloadProgress | undefined>(
    undefined
  );
  private readonly pending = new Map<string, number>();
  private readonly active = new Set<string>();
  private downloaded = 0;
  private remaining = 0;
  private unknown = 0;

  plan(files: File[]) {
    if (!files.length) return;
    if (!this.pending.size) this.downloaded = 0;
    for (const file of files) {
      const key = revision(file);
      if (this.pending.has(key)) continue;
      const size =
        file.size !== undefined && Number.isFinite(file.size) ? file.size : -1;
      this.pending.set(key, size);
      if (size < 0) this.unknown++;
      else this.remaining += size;
    }
    this.publish();
  }

  private publish() {
    this.progress$.next({
      downloaded: this.downloaded,
      remaining: this.unknown ? null : Math.max(0, this.remaining),
    });
  }

  async read(client: DriveClient, file: File, signal?: AbortSignal) {
    const key = revision(file);
    if (this.active.has(key)) return client.download(file.id, signal);
    this.active.add(key);
    if (!this.pending.has(key)) this.plan([file]);
    const planned = this.pending.get(key) ?? -1;
    let received = 0;
    const onChunk = (bytes: number) => {
      received += bytes;
      this.downloaded += bytes;
      if (planned >= 0) this.remaining -= bytes;
      this.publish();
    };
    try {
      const result = await client.download(
        file.id,
        signal,
        planned >= 0 && planned < 131072 ? undefined : onChunk
      );
      // A non-streaming response reports its size at completion.
      this.downloaded += (result?.byteLength ?? 0) - received;
      this.pending.delete(key);
      if (planned < 0) this.unknown--;
      else this.remaining -= planned - received;
      return result;
    } catch (error) {
      // Discard a partial attempt. A retry still needs the full file.
      this.downloaded -= received;
      if (planned >= 0) this.remaining += received;
      throw error;
    } finally {
      this.active.delete(key);
      this.publish();
    }
  }
}
