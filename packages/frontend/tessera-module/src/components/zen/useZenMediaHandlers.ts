import {
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { Attachment, MediaSettings, TesseraItem } from '@tessera/core';
import { createLocalId } from '../../services/createLocalId';
import {
  canCaptureNativeMedia,
  captureNativeMedia,
  deleteAndroidMediaFile,
  isAndroidNative,
  normalizeMediaSettings,
  pickNativeFiles,
} from '../../services/storage';
import { attachResultMessage, readAttachmentFile } from './zenMediaRead';
import { errorText, reportError } from '@atlas/shared';
import { useZenFileJobs } from './useZenFileJobs';

interface UseZenMediaHandlersArgs {
  allItems: TesseraItem[];
  mediaSettings?: MediaSettings;
  draftRef: MutableRefObject<TesseraItem | null>;
  baseItemRef: MutableRefObject<TesseraItem | null>;
  setDraft: Dispatch<SetStateAction<TesseraItem | null>>;
  setDirty: Dispatch<SetStateAction<boolean>>;
}

export function useZenMediaHandlers({
  allItems,
  mediaSettings,
  draftRef,
  baseItemRef,
  setDraft,
  setDirty,
}: UseZenMediaHandlersArgs) {
  const sessionCapturedPathsRef = useRef<Set<string>>(new Set());
  const allItemsRef = useRef(allItems);
  allItemsRef.current = allItems;
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const {
    mediaBusy,
    waitingForFiles,
    startJob,
    isLive,
    endJob,
    dropJobs,
    afterFiles,
  } = useZenFileJobs(setAttachmentError);
  const activeMediaSettings = normalizeMediaSettings(mediaSettings);

  const cleanupUnreferencedLocalPaths = (
    paths: Iterable<string>,
    options?: { excludeItemId?: string; keepPaths?: Set<string> }
  ) => {
    if (!isAndroidNative()) return;
    const seen = new Set<string>();
    const excludeId = options?.excludeItemId;
    const keepPaths = options?.keepPaths;
    for (const localPath of paths) {
      if (!localPath || seen.has(localPath) || keepPaths?.has(localPath))
        continue;
      seen.add(localPath);
      const stillReferenced = allItemsRef.current.some(
        other =>
          other.id !== excludeId &&
          !other.deletedAt &&
          Boolean(other.attachments?.some(att => att.localPath === localPath))
      );
      if (!stillReferenced) {
        void deleteAndroidMediaFile(localPath);
      }
    }
  };

  const cleanupAbortedSessionMedia = () => {
    dropJobs();
    if (sessionCapturedPathsRef.current.size === 0) return;
    const basePaths = new Set(
      (baseItemRef.current?.attachments ?? [])
        .map(att => att.localPath)
        .filter((p): p is string => Boolean(p))
    );
    const stale = Array.from(sessionCapturedPathsRef.current).filter(
      p => !basePaths.has(p)
    );
    sessionCapturedPathsRef.current.clear();
    if (stale.length > 0) {
      cleanupUnreferencedLocalPaths(stale, { keepPaths: basePaths });
    }
  };

  const handleFilesSelected = (
    files: FileList | null,
    source: 'file' | 'photo' | 'video' = 'file'
  ) => {
    const activeDraft = draftRef.current;
    if (!activeDraft || !files || !files.length) return;
    const targetDraftId = activeDraft.id;
    const fileArr = Array.from(files);
    const job = startJob();
    let tooLargeCount = 0;
    const readOne = (file: File) =>
      readAttachmentFile(
        file,
        source,
        activeMediaSettings,
        sessionCapturedPathsRef.current,
        () => {
          tooLargeCount += 1;
        }
      );
    void Promise.allSettled(fileArr.map(readOne)).then(results => {
      if (!isLive(job)) return;
      const added = results.flatMap(res =>
        res.status === 'fulfilled' && res.value ? [res.value] : []
      );
      const failures = results.flatMap((res, i) =>
        res.status === 'rejected'
          ? [
              `${fileArr[i]?.name} could not be read: ${errorText(res.reason, 'unknown error')}`,
            ]
          : []
      );
      const stubCount = added.filter(
        att => !att.dataUrl && !att.localPath && !att.blobHash
      ).length;
      if (added.length) {
        setDraft(current =>
          current && current.id === targetDraftId
            ? {
                ...current,
                attachments: [...(current.attachments ?? []), ...added],
              }
            : current
        );
        setDirty(true);
      }
      const message = attachResultMessage(tooLargeCount, failures, stubCount);
      // Also as a popup: a waiting save may close the editor right away.
      if (message) reportError(message, 'Attachments');
      endJob(job, message, added.length < fileArr.length);
    });
  };

  const handleCaptureMedia = async (
    mode: 'photo' | 'video',
    webFallbackInput: HTMLInputElement | null
  ) => {
    const activeDraft = draftRef.current;
    if (!activeDraft) return;
    if (
      !isAndroidNative() ||
      !activeMediaSettings.useDedicatedStorage ||
      !canCaptureNativeMedia()
    ) {
      webFallbackInput?.click();
      return;
    }
    const targetDraftId = activeDraft.id;
    const job = startJob();
    let error: string | null = null;
    try {
      const result = await captureNativeMedia(mode, activeMediaSettings);
      if (result.cancelled || !result.localPath) return;
      if (!isLive(job)) {
        cleanupUnreferencedLocalPaths([result.localPath]);
        return;
      }
      sessionCapturedPathsRef.current.add(result.localPath);
      const att: Attachment = {
        id: createLocalId('att'),
        name: result.name || (mode === 'video' ? 'video.mp4' : 'photo.jpg'),
        size: typeof result.size === 'number' ? result.size : 0,
        type: result.type || (mode === 'video' ? 'video/mp4' : 'image/jpeg'),
        dataUrl: null,
        localPath: result.localPath,
        thumbnailDataUrl: result.thumbnailDataUrl ?? null,
        source: mode,
      };
      setDraft(current =>
        current && current.id === targetDraftId
          ? { ...current, attachments: [...(current.attachments ?? []), att] }
          : current
      );
      setDirty(true);
    } catch (err) {
      error = reportError(err, 'Camera capture failed.');
    } finally {
      endJob(job, error, error !== null);
    }
  };

  const handlePickFiles = async (webFallbackInput: HTMLInputElement | null) => {
    const activeDraft = draftRef.current;
    if (!activeDraft) return;
    if (!isAndroidNative() || !activeMediaSettings.useDedicatedStorage) {
      webFallbackInput?.click();
      return;
    }
    const targetDraftId = activeDraft.id;
    const job = startJob();
    let error: string | null = null;
    try {
      const res = await pickNativeFiles(activeMediaSettings);
      if (!res) {
        webFallbackInput?.click();
        return;
      }
      if (res.cancelled || !res.files?.length) return;
      if (!isLive(job)) {
        cleanupUnreferencedLocalPaths(
          res.files.map(f => f.localPath).filter((p): p is string => Boolean(p))
        );
        return;
      }
      const added: Attachment[] = res.files.map(f => {
        if (f.localPath) sessionCapturedPathsRef.current.add(f.localPath);
        return {
          id: createLocalId('att'),
          name: f.name,
          size: f.size,
          type: f.type,
          dataUrl: null,
          localPath: f.localPath,
          thumbnailDataUrl: f.thumbnailDataUrl ?? null,
          source: f.source ?? 'file',
        };
      });
      if (added.length) {
        setDraft(current =>
          current && current.id === targetDraftId
            ? {
                ...current,
                attachments: [...(current.attachments ?? []), ...added],
              }
            : current
        );
        setDirty(true);
      }
    } catch (err) {
      error = reportError(err, 'Unable to attach files.');
    } finally {
      endJob(job, error, error !== null);
    }
  };

  const handleRemoveAttachment = (
    att: Attachment,
    allAttachments: Attachment[],
    patchDraft: (patch: Partial<TesseraItem>) => void
  ) => {
    patchDraft({ attachments: allAttachments.filter(a => a.id !== att.id) });
    const localPath = att.localPath;
    if (!localPath || !sessionCapturedPathsRef.current.has(localPath)) return;
    const inBase = Boolean(
      baseItemRef.current?.attachments?.some(a => a.localPath === localPath)
    );
    const stillInDraft = allAttachments.some(
      a => a.id !== att.id && a.localPath === localPath
    );
    if (!inBase && !stillInDraft) {
      sessionCapturedPathsRef.current.delete(localPath);
      cleanupUnreferencedLocalPaths([localPath]);
    }
  };

  return {
    activeMediaSettings,
    attachmentError,
    setAttachmentError,
    mediaBusy,
    waitingForFiles,
    afterFiles,
    sessionCapturedPathsRef,
    cleanupUnreferencedLocalPaths,
    cleanupAbortedSessionMedia,
    handleFilesSelected,
    handleCaptureMedia,
    handlePickFiles,
    handleRemoveAttachment,
  };
}
