import { GDRIVE_FOLDER_MIME } from './api';
import { DriveRequestError, StallLimit } from './drive-request';
import {
  FILE_FIELDS,
  ResumableUploader,
  type UploadMeta,
} from './resumable-upload';

export type { DriveClientOptions } from './drive-request';
export { DriveRequestError } from './drive-request';

/** Larger files use a resumable upload (Google: multipart is for <= 5 MB). */
const MULTIPART_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Minimal Google Drive v3 REST client (only what sync needs).
 *
 * `fetch` and the token source are injected so the client runs in a worker and
 * can be tested against an in-memory fake Drive.
 */
export interface DriveFile {
  id: string;
  name: string;
  mimeType?: string;
  createdTime?: string;
  modifiedTime?: string;
  size?: string;
  appProperties?: Record<string, string>;
}

export class DriveClient extends ResumableUploader {
  /** List every file matching `q` (follows pagination). */
  async list(q: string, signal?: AbortSignal): Promise<DriveFile[]> {
    const files: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q,
        spaces: 'drive',
        pageSize: '1000',
        fields: `nextPageToken,files(${FILE_FIELDS})`,
      });
      if (pageToken) params.set('pageToken', pageToken);
      const res = await this.request(
        `${this.apiBase}/files?${params}`,
        {},
        signal
      );
      const json = (await res.json()) as {
        files?: DriveFile[];
        nextPageToken?: string;
      };
      files.push(...(json.files ?? []));
      pageToken = json.nextPageToken;
    } while (pageToken);
    return files;
  }

  async createFolder(
    name: string,
    parentId: string | null,
    appProperties?: Record<string, string>
  ): Promise<DriveFile> {
    const res = await this.request(
      `${this.apiBase}/files?fields=${FILE_FIELDS}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          mimeType: GDRIVE_FOLDER_MIME,
          ...(parentId ? { parents: [parentId] } : {}),
          ...(appProperties ? { appProperties } : {}),
        }),
      }
    );
    return (await res.json()) as DriveFile;
  }

  /** Create a file with content in one multipart request. */
  async upload(
    meta: UploadMeta,
    data: Uint8Array,
    signal?: AbortSignal
  ): Promise<DriveFile> {
    if (data.byteLength > MULTIPART_MAX_BYTES) {
      return this.uploadResumable(meta, data, signal);
    }
    const boundary = `atlas${Math.random().toString(36).slice(2)}`;
    const metadata = JSON.stringify({
      name: meta.name,
      parents: [meta.parentId],
      mimeType: meta.mimeType ?? 'application/octet-stream',
      ...(meta.appProperties ? { appProperties: meta.appProperties } : {}),
    });
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
      `--${boundary}\r\nContent-Type: ${meta.mimeType ?? 'application/octet-stream'}\r\n\r\n`,
      data as BlobPart,
      `\r\n--${boundary}--`,
    ]);
    const res = await this.request(
      `${this.uploadBase}/files?uploadType=multipart&fields=${FILE_FIELDS}`,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      },
      signal
    );
    return (await res.json()) as DriveFile;
  }

  /** Replace the content (and optionally appProperties) of an existing file. */
  async updateContent(
    fileId: string,
    data: Uint8Array,
    appProperties?: Record<string, string>,
    signal?: AbortSignal
  ): Promise<DriveFile> {
    if (appProperties && data.byteLength <= MULTIPART_MAX_BYTES) {
      const boundary = `atlas${Math.random().toString(36).slice(2)}`;
      const metadata = JSON.stringify({ appProperties });
      const body = new Blob([
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
        `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
        data as BlobPart,
        `\r\n--${boundary}--`,
      ]);
      const res = await this.request(
        `${this.uploadBase}/files/${fileId}?uploadType=multipart&fields=${FILE_FIELDS}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body,
        },
        signal
      );
      return (await res.json()) as DriveFile;
    }
    const res = await this.request(
      `${this.uploadBase}/files/${fileId}?uploadType=media&fields=${FILE_FIELDS}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: data as BodyInit,
      },
      signal
    );
    const file = (await res.json()) as DriveFile;
    if (!appProperties) return file;
    return this.updateMetadata(fileId, { appProperties }, signal);
  }

  async updateMetadata(
    fileId: string,
    meta: { name?: string; appProperties?: Record<string, string> },
    signal?: AbortSignal
  ): Promise<DriveFile> {
    const res = await this.request(
      `${this.apiBase}/files/${fileId}?fields=${FILE_FIELDS}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(meta),
      },
      signal
    );
    return (await res.json()) as DriveFile;
  }

  /** Move a file or folder from one parent folder to another. */
  async move(
    fileId: string,
    toParentId: string,
    fromParentId: string,
    signal?: AbortSignal
  ): Promise<DriveFile> {
    const params = new URLSearchParams({
      addParents: toParentId,
      removeParents: fromParentId,
      fields: FILE_FIELDS,
    });
    const res = await this.request(
      `${this.apiBase}/files/${fileId}?${params}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
      signal
    );
    return (await res.json()) as DriveFile;
  }

  /** Download file content; `null` when the file no longer exists. */
  async download(
    fileId: string,
    signal?: AbortSignal,
    onChunk?: (bytes: number) => void
  ): Promise<Uint8Array | null> {
    const stall = new StallLimit();
    try {
      const res = await this.request(
        `${this.apiBase}/files/${fileId}?alt=media`,
        {},
        signal,
        () => stall.start()
      );
      if (!res.body || typeof TransformStream === 'undefined')
        return new Uint8Array(await res.arrayBuffer());
      const body = res.body.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            stall.restart();
            onChunk?.(chunk.byteLength);
            controller.enqueue(chunk);
          },
        })
      );
      return new Uint8Array(await new Response(body).arrayBuffer());
    } catch (error) {
      if (error instanceof DriveRequestError && error.status === 404) {
        return null;
      }
      throw error;
    } finally {
      stall.stop();
    }
  }

  /** Delete a file; a file that is already gone counts as deleted. */
  async delete(fileId: string, signal?: AbortSignal): Promise<void> {
    try {
      await this.request(
        `${this.apiBase}/files/${fileId}`,
        { method: 'DELETE' },
        signal
      );
    } catch (error) {
      if (error instanceof DriveRequestError && error.status === 404) {
        return;
      }
      throw error;
    }
  }
}

/** Quote a value for a Drive `q` expression. */
export function driveQuote(value: string) {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}
