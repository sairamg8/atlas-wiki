import type { TesseraItem, Workspace } from '@tessera/core';
import { ALL_WORKSPACES_ID } from '@tessera/core';

import { isTodoGroup } from '../hooks/todoGroups';

export interface TodoGroupMenu {
  create: () => void;
  rename: (id: string) => void;
  remove: (id: string) => void;
}

/**
 * The workspace switcher popover of WorkspaceTabs: all workspaces, each
 * workspace with its note count, the WIP mode toggle and create actions.
 * Every action closes the menu (onClose), in the same order as before.
 */
export function WorkspaceSwitchMenu({
  activeWorkspaceId,
  activeItems,
  sortedWorkspaces,
  singleWipMode,
  onSelectWorkspace,
  onToggleSingleWip,
  onCreateWorkspace,
  groups,
  onClose,
}: {
  activeWorkspaceId: string;
  activeItems: TesseraItem[];
  sortedWorkspaces: Workspace[];
  singleWipMode: boolean;
  onSelectWorkspace: (id: string) => void;
  onToggleSingleWip: () => void;
  onCreateWorkspace: () => void;
  groups: TodoGroupMenu;
  onClose: () => void;
}) {
  return (
    <div className="popover-menu ws-switch-popover" role="menu">
      <div
        style={{
          fontSize: 'var(--text-micro)',
          fontWeight: 700,
          color: 'var(--text-muted)',
          padding: '2px 8px',
        }}
      >
        WORKSPACES
      </div>
      <button
        type="button"
        className={`ws-switch-item ${activeWorkspaceId === ALL_WORKSPACES_ID ? 'active' : ''}`}
        onClick={() => {
          onSelectWorkspace(ALL_WORKSPACES_ID);
          onClose();
        }}
      >
        <span>🌐 All Workspaces</span>
        <span className="ws-count">{activeItems.length}</span>
      </button>
      {sortedWorkspaces.map(ws => {
        const count = activeItems.filter(i => i.workspaceId === ws.id).length;
        return (
          <button
            key={ws.id}
            type="button"
            className={`ws-switch-item ${activeWorkspaceId === ws.id ? 'active' : ''}`}
            onClick={() => {
              onSelectWorkspace(ws.id);
              onClose();
            }}
          >
            <span>
              {ws.icon} {ws.name}
            </span>
            <span className="ws-count">{count}</span>
          </button>
        );
      })}
      <hr
        style={{
          border: 'none',
          borderTop: '1px solid var(--border-subtle)',
          margin: '4px 0',
        }}
      />
      <button
        type="button"
        className="ws-switch-item"
        onClick={() => {
          onToggleSingleWip();
          onClose();
        }}
      >
        <span>
          {singleWipMode ? '✓ Single-WIP Auto-Hold' : 'Multi-WIP Mode'}
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          onClose();
          onCreateWorkspace();
        }}
      >
        + New workspace
      </button>
      <button
        type="button"
        onClick={() => {
          onClose();
          groups.create();
        }}
      >
        + New todo group
      </button>
      {isTodoGroup(activeWorkspaceId) &&
        sortedWorkspaces.some(ws => ws.id === activeWorkspaceId) && (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                groups.rename(activeWorkspaceId);
              }}
            >
              Rename this group
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                groups.remove(activeWorkspaceId);
              }}
            >
              Delete this group
            </button>
          </>
        )}
    </div>
  );
}
