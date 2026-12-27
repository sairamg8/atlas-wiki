import type { Attachment } from '@tessera/core';

/** Decoded text of a text/* data URL (base64 or percent-encoded); null if unreadable. */
export function decodeTextDataUrl(resolvedDataUrl: string): string | null {
  let decodedText: string | null = null;
  try {
    const commaIdx = resolvedDataUrl.indexOf(',');
    const header = commaIdx >= 0 ? resolvedDataUrl.slice(0, commaIdx) : '';
    const payload = commaIdx >= 0 ? resolvedDataUrl.slice(commaIdx + 1) : '';
    if (/;base64/i.test(header)) {
      decodedText = new TextDecoder().decode(
        Uint8Array.from(atob(payload), c => c.charCodeAt(0))
      );
    } else {
      decodedText = decodeURIComponent(payload);
    }
  } catch {
    decodedText = null;
  }
  return decodedText;
}

/**
 * The preview area of AttachmentPreviewModal: image, video, audio, PDF,
 * text, or a note when there is nothing to show inline.
 */
export function AttachmentPreviewBody({
  attachment,
  mime,
  mediaSrc,
  resolvedDataUrl,
  isImage,
  isVideo,
  isAudio,
  isPdfDataUrl,
  decodedText,
  onMediaError,
}: {
  attachment: Attachment;
  mime: string;
  mediaSrc: string | null;
  resolvedDataUrl: string | null;
  isImage: boolean;
  isVideo: boolean;
  isAudio: boolean;
  isPdfDataUrl: boolean;
  decodedText: string | null;
  onMediaError: () => void;
}) {
  return !mediaSrc ? (
    <p
      style={{
        margin: 0,
        fontSize: 'var(--text-meta)',
        color: 'var(--text-secondary)',
      }}
    >
      {attachment.localPath ? (
        <>
          <strong>{attachment.name}</strong> (
          {Math.max(1, Math.round(attachment.size / 1024))} KB) is stored in
          your dedicated device vault (<code>{attachment.localPath}</code>).
        </>
      ) : (
        <>
          <strong>{attachment.name}</strong> (
          {Math.max(1, Math.round(attachment.size / 1024))} KB) has no inline
          preview data on this device.
        </>
      )}
    </p>
  ) : isImage ? (
    <img
      src={mediaSrc ?? undefined}
      alt={attachment.name}
      onError={onMediaError}
      style={{
        maxWidth: '100%',
        borderRadius: 8,
        display: 'block',
        margin: '0 auto',
      }}
    />
  ) : isVideo ? (
    <video
      src={mediaSrc ?? undefined}
      controls
      playsInline
      onError={onMediaError}
      style={{
        width: '100%',
        maxHeight: '56dvh',
        borderRadius: 8,
        display: 'block',
        margin: '0 auto',
        background: '#000',
      }}
    />
  ) : isAudio ? (
    <audio
      src={mediaSrc ?? undefined}
      controls
      onError={onMediaError}
      style={{ width: '100%' }}
    />
  ) : isPdfDataUrl ? (
    <iframe
      src={resolvedDataUrl!}
      title={attachment.name}
      style={{
        width: '100%',
        height: '58dvh',
        border: 'none',
        borderRadius: 8,
      }}
    />
  ) : decodedText !== null ? (
    <pre
      style={{
        margin: 0,
        fontFamily: 'var(--font-mono)',
        fontSize: 'var(--text-meta)',
        whiteSpace: 'pre-wrap',
      }}
    >
      {decodedText}
    </pre>
  ) : (
    <p
      style={{
        margin: 0,
        fontSize: 'var(--text-meta)',
        color: 'var(--text-secondary)',
      }}
    >
      {attachment.localPath
        ? `Stored in Atlas Wiki private storage (${mime || 'file'}). Tap Open Externally to view it in a device app.`
        : `Ready for local download (${mime || 'binary file'}).`}
    </p>
  );
}
