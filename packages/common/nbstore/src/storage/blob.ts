import type { Connection } from '../connection';
import { type Storage } from './storage';

export interface BlobRecord {
  key: string;
  data: Uint8Array;
  mime: string;
  createdAt?: Date;
}

export interface ListedBlobRecord {
  key: string;
  mime: string;
  size: number;
  createdAt?: Date;
}

export type BlobSource =
  | { type: 'currentDoc'; workspaceId: string; docId: string }
  | {
      type: 'history';
      workspaceId: string;
      docId: string;
      timestampMs: number;
    };

export interface SourceBlobRecord extends ListedBlobRecord {
  source: BlobSource;
}

export interface SourceScopedBlobStorage {
  registerSource(source: BlobSource, signal?: AbortSignal): Promise<void>;
  unregisterSource(source: BlobSource): Promise<void>;
  readableSources(signal?: AbortSignal): AsyncIterable<SourceBlobRecord>;
}

export function isSourceScopedBlobStorage(
  storage: BlobStorage
): storage is BlobStorage & SourceScopedBlobStorage {
  return 'registerSource' in storage && 'readableSources' in storage;
}

export interface BlobStorage extends Storage {
  readonly storageType: 'blob';
  readonly isReadonly: boolean;
  /**
   * Which copy the remote is connected to, for example the folder on Drive;
   * null until connected. Marks of finished transfers hold for one copy only.
   */
  readonly remoteId?: string | null;
  /** A positive hit in an existing remote index avoids a local metadata read. */
  hasIndexedBlob?(key: string): boolean;
  /** When a device last added the file, as far as the remote index knows. */
  addedAt?(key: string): Date | undefined;
  /** Register missing files for progress reporting before transfer starts. */
  planDownloads?(missing: ListedBlobRecord[]): void;
  get(
    key: string,
    signal?: AbortSignal,
    source?: BlobSource
  ): Promise<BlobRecord | null>;
  set(blob: BlobRecord, signal?: AbortSignal): Promise<void>;
  /** A remote with `addedAt` keeps a file added after `unlessAddedAfter`. */
  delete(
    key: string,
    permanently: boolean,
    signal?: AbortSignal,
    unlessAddedAfter?: Date
  ): Promise<void>;
  release(signal?: AbortSignal): Promise<void>;
  list(signal?: AbortSignal): Promise<ListedBlobRecord[]>;
}

export abstract class BlobStorageBase implements BlobStorage {
  readonly storageType = 'blob';
  abstract readonly connection: Connection;
  abstract readonly isReadonly: boolean;
  abstract get(
    key: string,
    signal?: AbortSignal,
    source?: BlobSource
  ): Promise<BlobRecord | null>;
  abstract set(blob: BlobRecord, signal?: AbortSignal): Promise<void>;
  abstract delete(
    key: string,
    permanently: boolean,
    signal?: AbortSignal,
    unlessAddedAfter?: Date
  ): Promise<void>;
  abstract release(signal?: AbortSignal): Promise<void>;
  abstract list(signal?: AbortSignal): Promise<ListedBlobRecord[]>;
}
