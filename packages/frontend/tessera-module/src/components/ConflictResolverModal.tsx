import type { SyncConflict } from "@tessera/core";
import { formatTimeAgo, PRIORITY_FOLDERS, statusLabel, type TaskPriority } from "@tessera/core";
import { FocusPortal } from "./focusPortal";

const priorityLabel = (priority: TaskPriority = "medium") =>
  PRIORITY_FOLDERS.find((p) => p.key === priority)?.label ?? priority;

export function ConflictResolverModal({
  conflict,
  androidUi = false,
  onClose,
  onKeepLocal,
  onKeepRemote,
  onKeepBoth
}: {
  conflict: SyncConflict | null;
  androidUi?: boolean;
  onClose: () => void;
  onKeepLocal: () => void;
  onKeepRemote: (conflict: SyncConflict) => void;
  onKeepBoth: (conflict: SyncConflict) => void;
}) {
  if (!conflict) return null;

  return (
    <FocusPortal androidUi={androidUi}>
      <div className="modal-backdrop conflict-resolver-backdrop" onClick={onClose}>
        <div
          className="modal-card"
          role="dialog"
          aria-modal="true"
          aria-label={`Sync Conflict Detected (${conflict.itemKey})`}
          style={{ width: "min(620px, 100%)" }}
          onClick={(e) => e.stopPropagation()}
        >
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)" }}>
            Sync Conflict Detected ({conflict.itemKey})
          </h3>
          <p style={{ margin: 0, fontSize: "var(--text-meta)", color: "var(--text-secondary)" }}>
            Both this device and a remote device modified the same task. Choose which version to keep:
          </p>

          <div className="conflict-grid">
            <div className="conflict-pane">
              <strong style={{ color: "var(--active)" }}>This Device (Local)</strong>
              <div style={{ fontWeight: 600 }}>{conflict.localItem.title || "Untitled"}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: "var(--text-micro)", color: "var(--text-muted)" }}>
                <span>Status: {statusLabel(conflict.localItem.status)}</span>
                <span>· Priority: {priorityLabel(conflict.localItem.priority)}</span>
                {conflict.localItem.dueDate && <span>· Due: {conflict.localItem.dueDate}</span>}
                <span>· {formatTimeAgo(conflict.localItem.updatedAt)}</span>
              </div>
              <div style={{ color: "var(--text-secondary)", whiteSpace: "pre-wrap" }}>
                {(conflict.localItem.body || "(No description)").slice(0, 220)}
              </div>
            </div>
            <div className="conflict-pane">
              <strong style={{ color: "var(--spark)" }}>Cloud Device (Remote)</strong>
              <div style={{ fontWeight: 600 }}>{conflict.remoteItem.title || "Untitled"}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: "var(--text-micro)", color: "var(--text-muted)" }}>
                <span>Status: {statusLabel(conflict.remoteItem.status)}</span>
                <span>· Priority: {priorityLabel(conflict.remoteItem.priority)}</span>
                {conflict.remoteItem.dueDate && <span>· Due: {conflict.remoteItem.dueDate}</span>}
                <span>· {formatTimeAgo(conflict.remoteItem.updatedAt)}</span>
              </div>
              <div style={{ color: "var(--text-secondary)", whiteSpace: "pre-wrap" }}>
                {(conflict.remoteItem.body || "(No description)").slice(0, 220)}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="pill-btn" onClick={onClose}>Later</button>
            <button type="button" className="pill-btn" onClick={onKeepLocal}>Keep Local</button>
            <button type="button" className="pill-btn" onClick={() => onKeepRemote(conflict)}>Keep Cloud</button>
            <button type="button" className="primary-btn" onClick={() => onKeepBoth(conflict)}>Keep Both</button>
          </div>
        </div>
      </div>
    </FocusPortal>
  );
}
