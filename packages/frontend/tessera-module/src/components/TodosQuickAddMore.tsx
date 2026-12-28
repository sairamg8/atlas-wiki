import type { TaskPriority, TesseraItem } from '@tessera/core';

import { TodoRepeatRow } from './TodoRepeatRow';
import { TodoStepsField } from './TodoStepsField';
import { ZenDueTimeRow } from './ZenDueTimeRow';

/** What "More options" adds to a quick todo. */
export type QuickAddExtras = Pick<
  TesseraItem,
  'dueTime' | 'alertBeforeMin' | 'alertEveryMin' | 'repeat' | 'body'
> & {
  items: NonNullable<TesseraItem['items']>;
  /** As typed, separated by commas. */
  tagText: string;
};

/** What is typed in the quick-add bar and not added yet. */
export interface QuickAddDraft {
  title: string;
  priority: TaskPriority;
  dueDate: string;
  wsId: string;
  moreOpen: boolean;
  extras: QuickAddExtras;
  newStep: string;
}

export const NO_EXTRAS: QuickAddExtras = {
  dueTime: null,
  alertBeforeMin: null,
  alertEveryMin: null,
  repeat: null,
  body: '',
  items: [],
  tagText: '',
};

export function TodosQuickAddMore({
  id,
  extras,
  dueDate,
  defaultReminderMin,
  newStep,
  onNewStep,
  onChange,
  onDueDate,
}: {
  id: string;
  extras: QuickAddExtras;
  dueDate: string;
  /** Lead time a new alert starts with, or null for none. */
  defaultReminderMin: number | null;
  /** A subtask that is typed but not added yet. */
  newStep: string;
  onNewStep: (text: string) => void;
  onChange: (extras: QuickAddExtras) => void;
  onDueDate: (date: string) => void;
}) {
  const draft = { ...extras, id: 'quick-add', dueDate };
  const patchDraft = ({
    dueDate: nextDate,
    ...patch
  }: Partial<TesseraItem>) => {
    if (nextDate) onDueDate(nextDate);
    const setsTime = Boolean(patch.dueTime) && !extras.dueTime;
    onChange({
      ...extras,
      ...(setsTime ? { alertBeforeMin: defaultReminderMin } : {}),
      ...patch,
    } as QuickAddExtras);
  };

  return (
    <div id={id} className="todos-quick-more">
      <ZenDueTimeRow draft={draft} patchDraft={patchDraft} />
      <TodoRepeatRow draft={draft} patchDraft={patchDraft} />
      <TodoStepsField
        steps={extras.items}
        onChange={items => onChange({ ...extras, items })}
        newText={newStep}
        onNewText={onNewStep}
      />
      <input
        type="text"
        aria-label="Tags"
        className="inline-field"
        placeholder="Tags, separated by commas"
        value={extras.tagText}
        onChange={e => onChange({ ...extras, tagText: e.target.value })}
      />
      <textarea
        aria-label="Notes"
        className="inline-field todos-quick-notes"
        rows={2}
        placeholder="Notes"
        value={extras.body}
        onChange={e => onChange({ ...extras, body: e.target.value })}
      />
    </div>
  );
}
