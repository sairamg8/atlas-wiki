import { useEffect, useRef, useState } from 'react';
import type { Attachment } from '@tessera/core';
import { FocusPortal } from './focusPortal';
import {
  AttachmentPreviewBody,
  decodeTextDataUrl,
} from './AttachmentPreviewBody';
import { idbGetBlob } from '../services/idbStore';
import {
  getHostFileSaver,
  isAndroidNative,
  openAndroidLocalMedia,
  readNativeMediaDataUrl,
  resolveNativeMediaSrc,
} from '../services/storage';
import { reportError } from '@atlas/shared';

export function AttachmentPreviewModal({
  attachment,
  androidUi = false,
  onClose,
}: {
  attachment: Attachment | null;
  androidUi?: boolean;
  onClose: () => void;
}) {
  const [openError, setOpenError] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [protocolFailed, setProtocolFailed] = useState(false);
  const activeAttachmentIdRef = useRef<string | null>(attachment?.id ?? null);
  activeAttachmentIdRef.current = attachment?.id ?? null;

  useEffect(() => {
    setOpenError(null);
    setFallbackUrl(null);
    setProtocolFailed(false);
    if (!attachment || attachment.dataUrl) return;
    let cancelled = false;
    let timer: number | undefined;
    const load = async () => {
      if (attachment.blobHash) {
        const blobDataUrl = await idbGetBlob(attachment.blobHash).catch(
          () => null
        );
        if (!cancelled && blobDataUrl) {
          setFallbackUrl(blobDataUrl);
          return;
        }
      }
      if (
        !resolveNativeMediaSrc(attachment.localPath) &&
        attachment.localPath
      ) {
        const nativeDataUrl = await readNativeMediaDataUrl(
          attachment.localPath,
          attachment.type || 'application/octet-stream'
        );
        if (!cancelled && nativeDataUrl) {
          setFallbackUrl(nativeDataUrl);
          return;
        }
      }
      // It may still come from Drive.
      if (!cancelled && attachment.blobHash)
        timer = window.setTimeout(load, 2000);
    };
    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    attachment?.id,
    attachment?.dataUrl,
    attachment?.blobHash,
    attachment?.localPath,
    attachment?.type,
  ]);

  if (!attachment) return null;

  const mime = attachment.type || '';
  const nativeProtocolSrc = !protocolFailed
    ? resolveNativeMediaSrc(attachment.localPath)
    : null;
  const mediaSrc = attachment.dataUrl || fallbackUrl || nativeProtocolSrc;
  const isImage = Boolean(
    mediaSrc && (mime.startsWith('image/') || attachment.source === 'photo')
  );
  const isVideo = Boolean(
    mediaSrc && (mime.startsWith('video/') || attachment.source === 'video')
  );
  const isAudio = Boolean(mediaSrc && mime.startsWith('audio/'));
  const resolvedDataUrl =
    attachment.dataUrl ||
    (fallbackUrl?.startsWith('data:') ? fallbackUrl : null);
  const isPdfDataUrl = Boolean(
    // The web view of Android cannot show a PDF.
    !isAndroidNative() &&
    resolvedDataUrl &&
    resolvedDataUrl.startsWith('data:application/pdf;') &&
    (mime === 'application/pdf' || /\.pdf$/i.test(attachment.name))
  );
  const isText = Boolean(
    resolvedDataUrl &&
    (mime.startsWith('text/') ||
      /\.(md|txt|json|js|ts|css|html|csv|log)$/i.test(attachment.name))
  );

  const decodedText =
    isText && resolvedDataUrl ? decodeTextDataUrl(resolvedDataUrl) : null;

  const handleNativeMediaError = () => {
    if (protocolFailed || fallbackUrl || !attachment.localPath) return;
    const requestedId = attachment.id;
    setProtocolFailed(true);
    void readNativeMediaDataUrl(
      attachment.localPath,
      mime || 'application/octet-stream'
    ).then(url => {
      if (url && activeAttachmentIdRef.current === requestedId) {
        setFallbackUrl(url);
      }
    });
  };

  const canOpenNative = isAndroidNative() && Boolean(attachment.localPath);
  const handleOpenExternal = async () => {
    if (!attachment.localPath) return;
    setOpenError(null);
    try {
      await openAndroidLocalMedia(attachment.localPath, mime || undefined);
    } catch (err) {
      setOpenError(reportError(err, 'Unable to open file externally.'));
    }
  };

  const downloadUrl = resolvedDataUrl ?? mediaSrc;
  const saveWithHost = async (
    url: string,
    save: NonNullable<ReturnType<typeof getHostFileSaver>>
  ) => {
    setOpenError(null);
    try {
      await save(await (await fetch(url)).blob(), attachment.name);
    } catch (err) {
      setOpenError(reportError(err, 'Unable to save the file.'));
    }
  };

  return (
    <FocusPortal androidUi={androidUi}>
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal-card"
          role="dialog"
          aria-modal="true"
          aria-label={attachment.name}
          style={{ width: 'min(680px, 100%)', maxHeight: 'calc(100% - 20px)' }}
          onClick={e => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {attachment.name}
            </h3>
            <button
              type="button"
              autoFocus
              className="pill-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>

          <div
            style={{
              flex: 1,
              overflow: 'auto',
              maxHeight: '64dvh',
              borderRadius: 10,
              background: 'var(--surface-2)',
              padding: 10,
            }}
          >
            <AttachmentPreviewBody
              attachment={attachment}
              mime={mime}
              mediaSrc={mediaSrc}
              resolvedDataUrl={resolvedDataUrl}
              isImage={isImage}
              isVideo={isVideo}
              isAudio={isAudio}
              isPdfDataUrl={isPdfDataUrl}
              decodedText={decodedText}
              onMediaError={handleNativeMediaError}
            />
          </div>

          {attachment.localPath && (
            <div
              style={{
                fontSize: 'var(--text-micro)',
                color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)',
                wordBreak: 'break-all',
              }}
            >
              Stored at: {attachment.localPath}
            </div>
          )}

          {openError && (
            <div
              role="status"
              style={{ fontSize: 'var(--text-meta)', color: 'var(--danger)' }}
            >
              {openError}
            </div>
          )}

          {(downloadUrl || canOpenNative) && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              {canOpenNative && (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => void handleOpenExternal()}
                >
                  Open File
                </button>
              )}
              {downloadUrl && (
                <a
                  className="primary-btn"
                  href={downloadUrl}
                  download={attachment.name}
                  onClick={e => {
                    const save = getHostFileSaver();
                    if (!save) return;
                    e.preventDefault();
                    void saveWithHost(downloadUrl, save);
                  }}
                  style={{ textDecoration: 'none' }}
                >
                  ↓ Download Attachment
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </FocusPortal>
  );
}
