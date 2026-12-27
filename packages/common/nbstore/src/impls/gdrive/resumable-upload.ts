import type { DriveFile } from './drive-client';
import {
  DriveRequester,
  DriveRequestError,
  driveRequestError,
  RETRY_DELAYS_MS,
  retryWaitMs,
  sleep,
} from './drive-request';

export const FILE_FIELDS =
  'id,name,mimeType,createdTime,modifiedTime,size,appProperties';

/** Drive wants multiples of 256 KiB. */
const CHUNK_BYTES = 4 * 1024 * 1024;

export interface UploadMeta {
  name: string;
  parentId: string;
  mimeType?: string;
  appProperties?: Record<string, string>;
}

/** Drive refused for good: sending the same again cannot help. */
function isRefusal(error: unknown) {
  return error instanceof DriveRequestError && !error.retryable;
}

/** Bytes Drive has, from the `Range: bytes=0-<last>` header of a 308. */
function storedBytes(res: Response) {
  const last = res.headers.get('Range')?.match(/-(\d+)$/)?.[1];
  return last === undefined ? 0 : Number(last) + 1;
}

/** Uploads large files in chunks, and goes on where a failed upload stopped. */
export class ResumableUploader extends DriveRequester {
  /** Addresses of unfinished uploads, for the next call with the same file. */
  private readonly unfinished = new Map<string, string>();

  protected async uploadResumable(
    meta: UploadMeta,
    data: Uint8Array,
    signal?: AbortSignal
  ): Promise<DriveFile> {
    // Attachments are named by their content hash. Doc files are not (all
    // snapshots of a device share one name), so theirs are never remembered.
    const key = meta.appProperties
      ? null
      : JSON.stringify([meta.parentId, meta.name, data.byteLength]);
    let session = key ? this.unfinished.get(key) : undefined;
    let ask = session !== undefined;
    // Taken out while in use: a second call at the same time opens its own.
    if (key) this.unfinished.delete(key);
    session ??= await this.openSession(meta, data.byteLength, signal);
    for (let reopened = false; ; reopened = true) {
      try {
        return await this.sendChunks(session, meta, data, ask, signal);
      } catch (error) {
        const status = error instanceof DriveRequestError ? error.status : 0;
        if (status === 410 && !reopened) {
          session = await this.openSession(meta, data.byteLength, signal);
          ask = false;
          continue;
        }
        // A refused session stays refused; a rejected token says nothing
        // about the session.
        if (key && (!isRefusal(error) || status === 401)) {
          this.unfinished.set(key, session);
        }
        throw error;
      }
    }
  }

  private async openSession(
    meta: UploadMeta,
    size: number,
    signal?: AbortSignal
  ) {
    const mimeType = meta.mimeType ?? 'application/octet-stream';
    const start = await this.request(
      `${this.uploadBase}/files?uploadType=resumable&fields=${FILE_FIELDS}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': mimeType,
          'X-Upload-Content-Length': String(size),
        },
        body: JSON.stringify({
          name: meta.name,
          parents: [meta.parentId],
          mimeType,
          ...(meta.appProperties ? { appProperties: meta.appProperties } : {}),
        }),
      },
      signal
    );
    const session = start.headers.get('Location');
    if (!session) {
      throw new DriveRequestError(500, 'Google Drive gave no upload session.');
    }
    return session;
  }

  /**
   * Send what Drive does not have yet. With `ask`, and after every failure,
   * first ask the session how much that is: the answer may have been lost,
   * not the chunk. Throws status 410 when the session is gone.
   */
  private async sendChunks(
    session: string,
    meta: UploadMeta,
    data: Uint8Array,
    ask: boolean,
    signal?: AbortSignal
  ): Promise<DriveFile> {
    const total = data.byteLength;
    let offset = 0;
    /** Most bytes Drive ever reported; only more than that is progress. */
    let best = 0;
    let failures = 0;
    let forceRefresh = false;
    let refreshed = false;
    for (;;) {
      signal?.throwIfAborted();
      const token = await this.options.getAccessToken(forceRefresh);
      forceRefresh = false;
      const end = ask ? offset : Math.min(offset + CHUNK_BYTES, total);
      const range = ask ? '*' : `${offset}-${end - 1}`;
      let res: Response | undefined;
      try {
        res = await this.send(
          session,
          {
            method: 'PUT',
            headers: {
              'Content-Type': meta.mimeType ?? 'application/octet-stream',
              'Content-Range': `bytes ${range}/${total}`,
            },
            body: data.subarray(offset, end) as BodyInit,
          },
          token,
          signal
        );
        if (res.ok) return (await res.json()) as DriveFile;
        if (res.status === 401 && !refreshed) {
          forceRefresh = refreshed = ask = true;
          continue;
        }
        if (res.status === 404 || res.status === 410) {
          // Not 404: callers take that for a deleted file or workspace.
          throw new DriveRequestError(410, 'The upload session is gone.');
        }
        if (res.status !== 308) {
          throw driveRequestError(res, await res.text().catch(() => ''));
        }
        offset = storedBytes(res);
        const progress = offset > best;
        if (progress) {
          best = offset;
          failures = 0;
          refreshed = false;
        }
        // All bytes but no file: only asking again can finish this.
        if (offset < total && (progress || ask)) {
          ask = false;
          continue;
        }
        throw new DriveRequestError(
          500,
          'Google Drive did not store the file.'
        );
      } catch (error) {
        if (signal?.aborted || isRefusal(error)) throw error;
        if (failures === RETRY_DELAYS_MS.length) throw error;
        await sleep(retryWaitMs(failures++, res), signal);
        ask = true;
      }
    }
  }
}
