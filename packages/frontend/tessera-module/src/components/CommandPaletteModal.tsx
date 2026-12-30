import { type KeyboardEvent, useEffect, useState } from 'react';
import { FocusPortal } from './focusPortal';
import type {
  Attachment,
  ConflictPolicy,
  DriveSyncMeta,
  SyncConflict,
  TaskPriority,
  TesseraItem,
  TonePreset,
  ToneSettings,
  TasksSubView,
  ViewLens,
  Workspace,
} from '@tessera/core';
import { formatTimeAgo, statusLabel } from '@tessera/core';
import { Bell, Cloud, Pin, Search } from 'lucide-react';
import {
  checkAndroidNotificationPermission,
  checkAndroidOverlayPermission,
  copyTextToClipboard,
  isAndroidNative,
  isDesktopNative,
  openExternalUrl,
  requestAndroidNotificationPermission,
  requestAndroidOverlayPermission,
} from '../services/storage';
export function CommandPaletteModal({
  open,
  items,
  onClose,
  onSelectItem,
  onCreateDraft,
  onSetView,
  onToggleControls,
  onOpenSync,
  onOpenTones,
  onOpenGlobalSettings,
  expandedPlanning = false,
  androidUi = false,
}: {
  open: boolean;
  items: TesseraItem[];
  onClose: () => void;
  onSelectItem: (item: TesseraItem) => void;
  onCreateDraft: () => void;
  onSetView: (view: ViewLens, tasksMode?: TasksSubView) => void;
  onToggleControls: () => void;
  onOpenSync: () => void;
  onOpenTones: () => void;
  onOpenGlobalSettings?: () => void;
  expandedPlanning?: boolean;
  androidUi?: boolean;
}) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const actions: Array<{ label: string; sub: string; run: () => void }> = [
    { label: '+ Create New Todo', sub: 'Editor', run: onCreateDraft },
    {
      label: 'View: Tasks — Todos (Daily & Priorities)',
      sub: 'Lens',
      run: () => onSetView('tasks', 'todos'),
    },
    ...(expandedPlanning
      ? [
          {
            label: 'View: Today Desk (Spatial)',
            sub: 'Lens',
            run: () => onSetView('desk'),
          },
        ]
      : []),
    {
      label: 'View: Excalidraw Whiteboard',
      sub: 'Planning',
      run: () => onSetView('whiteboard'),
    },
    {
      label: 'View: Constellation Graph',
      sub: 'Lens',
      run: () => onSetView('constellation'),
    },
    {
      label: 'View: River & Focus Sessions',
      sub: 'Review',
      run: () => onSetView('river'),
    },
    { label: '🔔 Completion Tones & Overtime', sub: 'Audio', run: onOpenTones },
    { label: '☁ Google Drive Sync', sub: 'Sync', run: onOpenSync },
    { label: 'Hide / Show Controls (H)', sub: 'Zen', run: onToggleControls },
    ...(onOpenGlobalSettings
      ? [
          {
            label: '⚙ Global Settings (Theme, Sync & Reset)',
            sub: 'Settings',
            run: onOpenGlobalSettings,
          },
        ]
      : []),
  ];

  const matchedItems = items
    .filter(
      i =>
        !i.deletedAt &&
        (!q ||
          i.title.toLowerCase().includes(q) ||
          i.key.toLowerCase().includes(q) ||
          i.tags.some(t => t.toLowerCase().includes(q)))
    )
    .slice(0, 7);
  const matchedActions = actions.filter(
    a => !q || a.label.toLowerCase().includes(q)
  );

  /** Enter runs the first match, the arrow keys go through the list. */
  const moveOrRun = (e: KeyboardEvent<HTMLElement>) => {
    const rows = [
      ...e.currentTarget.querySelectorAll<HTMLElement>(
        'input, .cmd-palette-row'
      ),
    ];
    const at = rows.indexOf(e.target as HTMLElement);
    if (e.key === 'Enter' && at === 0 && !e.nativeEvent.isComposing) {
      e.preventDefault();
      rows[1]?.click();
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    rows[at + step]?.focus();
  };

  return (
    <FocusPortal androidUi={androidUi}>
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal-card cmd-palette-card"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          onClick={e => e.stopPropagation()}
          onKeyDown={moveOrRun}
        >
          <div className="cmd-palette-header">
            <Search
              size={16}
              color="var(--text-muted)"
              style={{ flexShrink: 0 }}
            />
            <input
              autoFocus
              type="text"
              className="cmd-palette-input"
              placeholder="Jump to a todo, a view or a setting…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onClose();
                }
              }}
            />
            <span className="key-badge">ESC</span>
          </div>
          <div className="cmd-palette-list">
            {matchedItems.map(it => (
              <button
                key={it.id}
                type="button"
                className="cmd-palette-row"
                onClick={() => {
                  onSelectItem(it);
                  onClose();
                }}
              >
                <span className="cmd-palette-title">
                  <strong>{it.key}</strong> · {it.title}
                </span>
                <span className="cmd-palette-sub">
                  {statusLabel(it.status)}
                </span>
              </button>
            ))}
            {matchedActions.map(act => (
              <button
                key={act.label}
                type="button"
                className="cmd-palette-row"
                onClick={() => {
                  act.run();
                  onClose();
                }}
              >
                <span className="cmd-palette-title">{act.label}</span>
                <span className="cmd-palette-sub">{act.sub}</span>
              </button>
            ))}
            {matchedItems.length + matchedActions.length === 0 && (
              <p className="todos-group-empty">Nothing found.</p>
            )}
          </div>
        </div>
      </div>
    </FocusPortal>
  );
}
