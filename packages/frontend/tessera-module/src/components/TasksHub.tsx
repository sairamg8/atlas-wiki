import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import {
  toLocalIsoDate,
  type ActiveFocusState,
  type AppPreferences,
  type TesseraItem,
  type TesseraSnapshot,
} from '@tessera/core';
import type {
  CommitNewItemOptions,
  ItemDraftInput,
} from '../hooks/useItemCreation';
import { promptAndroidFocusPermissions } from '../hooks/androidFocusPermissions';
import { keepFirstAlert } from '../services/defaultReminder';
import type { QuickAddDraft } from './TodosQuickAddMore';
import { TodosView } from './TodosView';

export interface TasksHubProps {
  prefs: AppPreferences;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  snapshot: TesseraSnapshot;
  workspaceItems: TesseraItem[];
  overdueItems: TesseraItem[];
  activeFocus: ActiveFocusState | null;
  commitNewItem: (
    partial: ItemDraftInput,
    opts?: CommitNewItemOptions
  ) => TesseraItem;
  showToast: (
    message: string,
    opts?: { durationMs?: number; actionLabel?: string; onAction?: () => void }
  ) => void;
  openNewDraftInZen: (partial?: Partial<ItemDraftInput>) => Promise<void>;
  applyItemUpdateWithWip: (id: string, patch: Partial<TesseraItem>) => void;
  openItemInZen: (id: string) => Promise<void>;
  handleStartFocus: (item: string | TesseraItem) => Promise<void>;
  handleRollOverOverdue: () => void;
  quickAddDraftRef: MutableRefObject<QuickAddDraft | null>;
}

/** HH:mm for "now", local time. */
function nowHhMm(now = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * Atlas: Tasks is one screen, the date-grouped Todos list. The old
 * Todos / List / Board switch is gone (List and Board showed the same todos).
 */
export function TasksHub(props: TasksHubProps) {
  const {
    prefs,
    setPrefs,
    snapshot,
    workspaceItems,
    overdueItems,
    activeFocus,
    showToast,
    commitNewItem,
    openNewDraftInZen,
    applyItemUpdateWithWip,
    openItemInZen,
    handleStartFocus,
    handleRollOverOverdue,
    quickAddDraftRef,
  } = props;

  return (
    <div className="tasks-hub">
      <div className="tasks-hub-body">
        <TodosView
          items={workspaceItems}
          tethers={(snapshot.tethers ?? []).filter(t => !t.deletedAt)}
          overdueItems={overdueItems}
          workspaces={snapshot.workspaces}
          activeWorkspaceId={prefs.activeWorkspaceId}
          defaultWorkspaceId={
            snapshot.workspaces.find(w => !w.deletedAt)?.id ?? 'ws_personal'
          }
          activeFocus={activeFocus}
          autoCarryForward={prefs.autoCarryForwardTodos !== false}
          expandedPlanning={prefs.expandedPlanning === true}
          onToggleExpandedPlanning={() =>
            setPrefs(p => ({
              ...p,
              expandedPlanning: p.expandedPlanning !== true,
              ...(p.expandedPlanning === true && p.view === 'desk'
                ? { view: 'tasks' }
                : {}),
            }))
          }
          onRollOverOverdue={handleRollOverOverdue}
          defaultReminderMin={prefs.defaultReminderMin}
          quickAddDraftRef={quickAddDraftRef}
          onCreateInline={(payload, opts) => {
            commitNewItem(
              { ...payload, ...keepFirstAlert(payload, Date.now()) },
              opts
            );
            showToast('Added todo');
            if (payload.alertBeforeMin != null)
              promptAndroidFocusPermissions(showToast, true);
          }}
          onCreateTodo={() => {
            // Dated "now", so the todo records exactly when it was created.
            const now = new Date();
            void openNewDraftInZen({
              status: 'todo',
              vitality: 'spark',
              dueDate: toLocalIsoDate(now.getTime()),
              dueTime: nowHhMm(now),
            });
          }}
          onUpdateItem={applyItemUpdateWithWip}
          onSelectItem={id => void openItemInZen(id)}
          onStartFocus={id => void handleStartFocus(id)}
          onShowToast={showToast}
        />
      </div>
    </div>
  );
}
