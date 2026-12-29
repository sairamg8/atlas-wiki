import { X } from 'lucide-react';

import type { TodosModel } from '../hooks/useTodosModel';

interface AppToastsProps {
  toast: TodosModel['toast'];
  dismissToast: TodosModel['dismissToast'];
  remoteCompletionNotice: TodosModel['remoteCompletionNotice'];
  setRemoteCompletionNotice: TodosModel['setRemoteCompletionNotice'];
  openItemInZen: TodosModel['openItemInZen'];
}

/**
 * Bottom notices: "focus completed on synced device" (stacks above) and the
 * general toast with its optional action (Undo, Cancel) and a close button.
 */
export function AppToasts({
  toast,
  dismissToast,
  remoteCompletionNotice,
  setRemoteCompletionNotice,
  openItemInZen,
}: AppToastsProps) {
  return (
    <>
      {remoteCompletionNotice && (
        <div
          className={`toast-pill is-remote-completion ${toast ? 'is-stacked' : ''}`}
          role="status"
          aria-live="polite"
          style={{
            borderRadius: 14,
            padding: '10px 14px',
            maxWidth: 'min(380px, calc(100vw - 28px))',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              minWidth: 0,
            }}
          >
            <strong
              style={{ fontSize: 'var(--text-meta)', color: 'var(--crystal)' }}
            >
              Focus completed on synced device
            </strong>
            <span
              style={{
                fontSize: 'var(--text-micro)',
                color: 'var(--text-secondary)',
              }}
            >
              {remoteCompletionNotice.itemKey} ·{' '}
              {remoteCompletionNotice.itemTitle} (
              {remoteCompletionNotice.elapsedMin}m)
            </span>
          </span>
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <button
              type="button"
              className="toast-undo-btn"
              onClick={() => {
                const targetId = remoteCompletionNotice.itemId;
                setRemoteCompletionNotice(null);
                void openItemInZen(targetId);
              }}
            >
              Open
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ padding: '4px 10px', fontSize: 'var(--text-micro)' }}
              onClick={() => setRemoteCompletionNotice(null)}
            >
              Dismiss
            </button>
          </span>
        </div>
      )}

      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          <span style={{ flex: '1 1 auto', minWidth: 0 }}>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="toast-undo-btn"
              onClick={() => {
                // First, as the action may show a message of its own.
                dismissToast();
                toast.onAction?.();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label="Close message"
            onClick={dismissToast}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
