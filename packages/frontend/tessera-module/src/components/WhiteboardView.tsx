import { useMemo } from 'react';
import { Excalidraw } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { WhiteboardDoc } from '@tessera/core';
import { ALL_WORKSPACES_ID, formatTimeAgo } from '@tessera/core';
import { Folder, Pencil, Plus, X } from 'lucide-react';
import { WhiteboardSidebar } from './WhiteboardSidebar';
import type { WhiteboardViewProps } from './whiteboardViewTypes';
import { useWhiteboardDrawer } from './useWhiteboardDrawer';
import { useWhiteboardScene } from './useWhiteboardScene';

export function WhiteboardView({
  boards,
  workspaces,
  items,
  activeWorkspaceId,
  activeBoardId,
  sidebarCollapsed,
  collapsedFolders,
  theme,
  onSelectBoard,
  onToggleSidebar,
  onToggleFolder,
  onSaveBoardScene,
  onOpenNewBoardModal,
  onRenameBoard,
  onDeleteBoard,
}: WhiteboardViewProps) {
  const activeBoards = useMemo(
    () => boards.filter(b => !b.deletedAt),
    [boards]
  );
  const activeBoard =
    activeBoards.find(b => b.id === activeBoardId) ??
    activeBoards.find(
      b =>
        activeWorkspaceId === ALL_WORKSPACES_ID ||
        b.workspaceId === activeWorkspaceId
    ) ??
    activeBoards[0] ??
    null;

  const { initialData, onChange, onReady, flushPendingSave } =
    useWhiteboardScene(activeBoard, onSaveBoardScene);
  const { isMobile, mobileDrawerOpen, setMobileDrawerOpen } =
    useWhiteboardDrawer();
  const isSidebarHidden = isMobile ? !mobileDrawerOpen : sidebarCollapsed;

  const wsMap = useMemo(
    () => new Map(workspaces.map(w => [w.id, w])),
    [workspaces]
  );
  const liveItems = useMemo(() => items.filter(i => !i.deletedAt), [items]);
  const itemById = useMemo(
    () => new Map(liveItems.map(i => [i.id, i])),
    [liveItems]
  );
  const itemByKey = useMemo(
    () => new Map(liveItems.map(i => [i.key, i])),
    [liveItems]
  );
  const activeWs = activeBoard ? wsMap.get(activeBoard.workspaceId) : null;

  const renderBoardRow = (b: WhiteboardDoc) => (
    <div key={b.id} className="wb-board-row">
      <button
        type="button"
        className={`wb-board-btn ${activeBoard?.id === b.id ? 'active' : ''}`}
        onClick={() => {
          flushPendingSave();
          onSelectBoard(b.id);
          if (isMobile) setMobileDrawerOpen(false);
        }}
        title={b.name}
      >
        📐 {b.name}
      </button>
      <button
        type="button"
        className="tab-del-x"
        title="Rename Board"
        aria-label={`Rename ${b.name}`}
        onClick={() => onRenameBoard(b.id)}
      >
        <Pencil size={12} />
      </button>
      <button
        type="button"
        className="tab-del-x"
        title="Delete Board"
        aria-label={`Delete ${b.name}`}
        onClick={() => onDeleteBoard(b.id)}
      >
        <X size={12} />
      </button>
    </div>
  );

  return (
    <div className="whiteboard-shell">
      {/* Compact Whiteboard Selector Dropdown Bar */}
      <div className="whiteboard-toolbar">
        <div className="wb-toolbar-controls">
          <button
            type="button"
            className="pill-btn wb-folders-btn"
            onClick={() => {
              if (isMobile) {
                setMobileDrawerOpen(o => !o);
              } else {
                onToggleSidebar();
              }
              window.setTimeout(
                () => window.dispatchEvent(new Event('resize')),
                180
              );
            }}
            title={
              isSidebarHidden
                ? 'Show Folder Sidebar'
                : 'Collapse Folder Sidebar'
            }
          >
            <Folder size={13} />
            <span className="wb-folders-label-full">
              {isSidebarHidden ? 'Show Folders' : 'Hide Folders'}
            </span>
            <span className="wb-folders-label-short">Folders</span>
          </button>

          <select
            className="select-pill wb-board-select"
            aria-label="Select Active Whiteboard"
            disabled={activeBoards.length === 0}
            value={activeBoard?.id ?? ''}
            onChange={e => {
              flushPendingSave();
              onSelectBoard(e.target.value);
            }}
          >
            {activeBoards.length === 0 && <option value="">No boards</option>}
            {activeBoards.map(b => {
              const ws = wsMap.get(b.workspaceId);
              const linked = b.taskId
                ? itemById.get(b.taskId)
                : b.taskKey
                  ? itemByKey.get(b.taskKey)
                  : null;
              return (
                <option key={b.id} value={b.id}>
                  {ws ? `${ws.icon} ` : ''}
                  {linked ? `${linked.key} · ` : ''}
                  {b.name}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            className="pill-btn wb-new-board-btn"
            onClick={() => onOpenNewBoardModal()}
          >
            <Plus size={13} />
            <span className="wb-new-label-full">New Board</span>
            <span className="wb-new-label-short">New</span>
          </button>
        </div>

        <div className="wb-toolbar-meta">
          {activeBoard
            ? `${activeWs?.name ?? 'Workspace'}${activeBoard.taskKey ? ` / ${activeBoard.taskKey}` : ''} · ${formatTimeAgo(activeBoard.updatedAt)}`
            : 'Create a board to start diagramming'}
        </div>
      </div>

      <div
        className="wb-layout"
        style={{ flex: 1, minHeight: 0, position: 'relative' }}
      >
        <WhiteboardSidebar
          workspaces={workspaces}
          activeBoards={activeBoards}
          activeWorkspaceId={activeWorkspaceId}
          collapsedFolders={collapsedFolders}
          activeBoard={activeBoard}
          activeWs={activeWs}
          isMobile={isMobile}
          mobileDrawerOpen={mobileDrawerOpen}
          isSidebarHidden={isSidebarHidden}
          itemById={itemById}
          itemByKey={itemByKey}
          onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
          onToggleFolder={onToggleFolder}
          onOpenNewBoardModal={onOpenNewBoardModal}
          renderBoardRow={renderBoardRow}
        />

        <div className="wb-main-area">
          {activeBoard ? (
            <Excalidraw
              key={activeBoard.id}
              excalidrawAPI={onReady}
              theme={theme === 'warm' ? 'light' : 'dark'}
              initialData={initialData as never}
              onChange={onChange}
            />
          ) : (
            <div
              style={{ display: 'grid', placeItems: 'center', height: '100%' }}
            >
              <button
                type="button"
                className="primary-btn"
                onClick={() => onOpenNewBoardModal()}
              >
                <Plus size={14} /> Create First Planning Board
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
