import type { Attachment, MediaSettings } from '@tessera/core';
import { createLocalId } from '../../services/createLocalId';
import { idbSaveBlob } from '../../services/idbStore';
import { isAndroidNative, saveNativeMediaFile } from '../../services/storage';
import { hashDataUrlSha256 } from './zenMediaHash';

/** Reading picked files into attachments for useZenMediaHandlers. */

/** Files up to this size keep an inline data URL preview. */
export const MAX_PREVIEW_BYTES = 1_500_000;
/** Files above this size are refused (their bytes would be stored nowhere). */
export const MAX_IDB_BLOB_BYTES = 25_000_000;

/**
 * Read one file: store its bytes in IndexedDB by hash and, on Android with
 * dedicated storage, in the media folder (recorded in sessionCapturedPaths).
 * Resolves null when the file is too large (onTooLarge) and rejects with the
 * real error when it cannot be read.
 */
export function readAttachmentFile(
  file: File,
  source: 'file' | 'photo' | 'video',
  activeMediaSettings: MediaSettings,
  sessionCapturedPaths: Set<string>,
  onTooLarge: () => void
): Promise<Attachment | null> {
  return new Promise<Attachment | null>((resolve, reject) => {
    const metadata = {
      id: createLocalId('att'),
      name: file.name,
      size: file.size,
      type: file.type,
      source,
    };
    if (file.size > MAX_IDB_BLOB_BYTES) {
      // B-31: do not create a phantom metadata-only attachment whose bytes are stored nowhere.
      onTooLarge();
      resolve(null);
      return;
    }
    const reader = new FileReader();
    const store = async () => {
      const dataUrl = String(reader.result || '') || null;
      if (!dataUrl) {
        resolve({ ...metadata, dataUrl: null });
        return;
      }
      const computedHash = await hashDataUrlSha256(dataUrl);
      const blobSaved = computedHash
        ? await idbSaveBlob(computedHash, dataUrl)
        : false;
      const blobHash = blobSaved ? computedHash : null;
      let localPath: string | null = null;
      if (isAndroidNative() && activeMediaSettings.useDedicatedStorage) {
        const fallbackName =
          file.name ||
          `${source}_${Date.now()}.${file.type.startsWith('video/') ? 'mp4' : 'jpg'}`;
        localPath = await saveNativeMediaFile(
          activeMediaSettings.storageFolderName,
          fallbackName,
          dataUrl,
          activeMediaSettings.hideFromGallery
        );
        if (localPath) {
          sessionCapturedPaths.add(localPath);
        }
      }
      resolve({
        ...metadata,
        dataUrl: file.size <= MAX_PREVIEW_BYTES ? dataUrl : null,
        ...(localPath ? { localPath } : {}),
        ...(blobHash ? { blobHash } : {}),
      });
    };
    reader.onload = () => void store().catch(reject);
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('Reading was cancelled.'));
    reader.readAsDataURL(file);
  });
}

/** The message shown after attaching files, or null when all went well. */
export function attachResultMessage(
  tooLargeCount: number,
  failures: string[],
  stubCount: number
): string | null {
  let message: string | null;
  if (tooLargeCount > 0) {
    const tooLarge = `${tooLargeCount} file${tooLargeCount === 1 ? ' is' : 's are'} larger than ${Math.round(MAX_IDB_BLOB_BYTES / 1_000_000)} MB and could not be attached.`;
    message = [tooLarge, ...failures].join(' ');
  } else if (failures.length > 0) {
    message = failures.join(' ');
  } else if (stubCount > 0) {
    message = `${stubCount} file${stubCount === 1 ? '' : 's'} exceeded the 1.5 MB browser preview limit and ${stubCount === 1 ? 'was' : 'were'} added as metadata-only reference (file bytes not stored).`;
  } else {
    message = null;
  }
  return message;
}
