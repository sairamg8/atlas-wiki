import type {
  ActiveFocusState,
  TaskPriority,
  TesseraItem,
  Tether,
  Workspace,
} from '@tessera/core';
import { PRIORITY_FOLDERS } from '@tessera/core';
import type { MutableRefObject } from 'react';
import type {
  CommitNewItemOptions,
  ItemDraftInput,
} from '../hooks/useItemCreation';
import type { QuickAddDraft } from './TodosQuickAddMore';

export interface TodosViewProps {
  items: TesseraItem[];
  tethers?: Tether[];
  overdueItems: TesseraItem[];
  workspaces?: Workspace[];
  activeWorkspaceId: string;
  defaultWorkspaceId: string;
  activeFocus: ActiveFocusState | null;
  autoCarryForward: boolean;
  expandedPlanning?: boolean;
  onToggleExpandedPlanning?: () => void;
  onRollOverOverdue: () => void;
  onCreateInline: (
    payload: ItemDraftInput,
    opts?: CommitNewItemOptions
  ) => void;
  /** Prefs: lead time of a new todo's alert (undefined = 10 minutes, 0 or null = off). */
  defaultReminderMin?: number | null;
  /** Opens the full create form for a todo dated now (title, time, reminder). */
  onCreateTodo?: () => void;
  /** Keeps the text of the quick-add bar while another view is open. */
  quickAddDraftRef?: MutableRefObject<QuickAddDraft | null>;
  onUpdateItem: (id: string, patch: Partial<TesseraItem>) => void;
  onSelectItem: (id: string) => void;
  onStartFocus: (id: string) => void;
  onShowToast?: (
    message: string,
    opts?: { actionLabel?: string; onAction?: () => void }
  ) => void;
}

/** "today" rows hide their due-date chip; other date groups show it. */
export type TodoScope = 'today' | 'open';

export const PRIO_META = new Map(PRIORITY_FOLDERS.map(p => [p.key, p]));
export const PRIO_CYCLE: TaskPriority[] = ['critical', 'high', 'medium', 'low'];

export function formatHeadingDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
