import { useEffect, useId, useRef, useState } from 'react';
import type { TaskPriority, Workspace } from '@tessera/core';
import {
  ALL_WORKSPACES_ID,
  PRIORITY_FOLDERS,
  shiftLocalIsoDate,
} from '@tessera/core';
import { Calendar, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useFocusWithin } from '../hooks/useFocusWithin';
import { useQuickAddDate } from '../hooks/useQuickAddDate';
import { DEFAULT_REMINDER_MIN } from '../services/defaultReminder';
import {
  NO_EXTRAS,
  TodosQuickAddMore,
  type QuickAddExtras,
} from './TodosQuickAddMore';
import type { TodosViewProps } from './todosViewTypes';
import { addTypedStep, parseTagTokens } from './zenTagUtils';

interface TodosQuickAddProps extends Pick<
  TodosViewProps,
  'defaultReminderMin' | 'onShowToast' | 'onCreateInline' | 'quickAddDraftRef'
> {
  todayIso: string;
  activeWorkspaceId: string;
  defaultWorkspaceId: string;
  workspaces: Workspace[];
}

export function TodosQuickAdd({
  todayIso,
  activeWorkspaceId,
  defaultWorkspaceId,
  workspaces,
  defaultReminderMin = DEFAULT_REMINDER_MIN,
  onShowToast,
  onCreateInline,
  quickAddDraftRef,
}: TodosQuickAddProps) {
  const left = quickAddDraftRef?.current;
  const tomorrowIso = shiftLocalIsoDate(todayIso, 1);
  const [title, setTitle] = useState(left?.title ?? '');
  const [priority, setPriority] = useState<TaskPriority>(
    left?.priority ?? 'medium'
  );
  const date = useQuickAddDate(todayIso, left?.dueDate);
  const { dueDate, error: dateError } = date;
  const [wsId, setWsId] = useState<string>(
    left?.wsId ??
      (activeWorkspaceId === ALL_WORKSPACES_ID
        ? defaultWorkspaceId
        : activeWorkspaceId)
  );
  const [moreOpen, setMoreOpen] = useState(left?.moreOpen ?? false);
  const [extras, setExtras] = useState<QuickAddExtras>(
    left?.extras ?? NO_EXTRAS
  );
  const [newStep, setNewStep] = useState(left?.newStep ?? '');
  useEffect(() => {
    if (!quickAddDraftRef) return;
    quickAddDraftRef.current = {
      title,
      priority,
      dueDate,
      wsId,
      moreOpen,
      extras,
      newStep,
    };
  });
  const moreId = useId();
  const { within: focusWithin, handlers: focusHandlers } = useFocusWithin();
  const lastSubmitRef = useRef<{ text: string; at: number } | null>(null);

  const activeWorkspaces = workspaces.filter(w => !w.deletedAt);
  const effectiveActiveWorkspaceId =
    activeWorkspaceId !== ALL_WORKSPACES_ID &&
    activeWorkspaces.some(w => w.id === activeWorkspaceId)
      ? activeWorkspaceId
      : ALL_WORKSPACES_ID;
  const showWsPicker =
    effectiveActiveWorkspaceId === ALL_WORKSPACES_ID &&
    activeWorkspaces.length > 1;
  const resolvedWs =
    effectiveActiveWorkspaceId !== ALL_WORKSPACES_ID
      ? effectiveActiveWorkspaceId
      : activeWorkspaces.some(w => w.id === wsId)
        ? wsId
        : defaultWorkspaceId;

  const submit = () => {
    const clean = title.trim();
    if (!clean) return;
    if (!date.settle()) return;
    const now = Date.now();
    if (
      lastSubmitRef.current &&
      lastSubmitRef.current.text === clean &&
      now - lastSubmitRef.current.at < 450
    ) {
      return;
    }
    lastSubmitRef.current = { text: clean, at: now };
    const items = addTypedStep(extras.items, newStep);
    onCreateInline(
      {
        title: clean,
        type: items.length > 0 ? 'checklist' : 'note',
        status: 'todo',
        vitality: 'spark',
        priority,
        estimatedMin: 25,
        workspaceId: resolvedWs,
        clusterId: null,
        dueDate,
        dueTime: extras.dueTime,
        alertBeforeMin: extras.alertBeforeMin,
        alertEveryMin: extras.alertEveryMin,
        repeat: extras.repeat,
        body: extras.body.trim(),
        items: items.length > 0 ? items : undefined,
        tags: parseTagTokens(extras.tagText),
      },
      { autoStart: false }
    );
    if (dueDate > todayIso) {
      onShowToast?.(`Added to ${dueDate}`);
    }
    setTitle('');
    setExtras(NO_EXTRAS);
    setNewStep('');
    date.reset();
  };

  return (
    <div className="todos-quick-bar" {...focusHandlers}>
      <div className="todos-quick-row">
        <Plus size={16} className="todos-quick-plus" aria-hidden="true" />
        <input
          type="text"
          enterKeyHint="done"
          className="todos-quick-main-input"
          placeholder="Add a todo for today…"
          aria-label="New todo title"
          value={title}
          onChange={e => setTitle(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {title.trim().length > 0 && (
          <button
            type="button"
            className="primary-btn todos-quick-submit"
            onClick={submit}
          >
            Add
          </button>
        )}
      </div>

      {/* Priority/date chips only appear while adding: keeps the idle screen quiet. */}
      {(moreOpen || focusWithin || title.trim().length > 0 || dateError) && (
        <div className="todos-quick-meta">
          <div
            className="todos-prio-pills"
            role="group"
            aria-label="Task Priority"
          >
            {PRIORITY_FOLDERS.map(p => (
              <button
                key={p.key}
                type="button"
                className={`todos-prio-chip ${priority === p.key ? 'is-selected' : ''}`}
                style={{ ['--prio-color' as string]: p.color }}
                aria-pressed={priority === p.key}
                onClick={() => setPriority(p.key)}
                title={p.label}
              >
                {p.code}
              </button>
            ))}
          </div>

          <div className="todos-date-pills">
            <button
              type="button"
              className={`todos-date-chip ${dueDate === todayIso ? 'is-selected' : ''}`}
              onClick={() => date.use(todayIso)}
            >
              Today
            </button>
            <button
              type="button"
              className={`todos-date-chip ${dueDate === tomorrowIso ? 'is-selected' : ''}`}
              onClick={() => date.use(tomorrowIso)}
            >
              Tomorrow
            </button>
            <label className="todos-date-picker-wrap" title="Pick due date">
              <Calendar size={12} aria-hidden="true" />
              <input
                type="date"
                min={todayIso}
                aria-label="Todo due date"
                className="todos-date-input"
                value={date.draft}
                onChange={e => date.type(e.target.value)}
                onBlur={date.settle}
              />
            </label>
          </div>

          {showWsPicker && (
            <select
              aria-label="Todo workspace"
              className="todos-ws-select"
              value={resolvedWs}
              onChange={e => setWsId(e.target.value)}
            >
              {activeWorkspaces.map(w => (
                <option key={w.id} value={w.id}>
                  {w.icon} {w.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className="todos-date-chip todos-more-toggle"
            aria-expanded={moreOpen}
            aria-controls={moreId}
            onClick={() => setMoreOpen(open => !open)}
          >
            More options
            {moreOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      )}

      {moreOpen && (
        <TodosQuickAddMore
          id={moreId}
          extras={extras}
          dueDate={dueDate}
          defaultReminderMin={defaultReminderMin || null}
          newStep={newStep}
          onNewStep={setNewStep}
          onChange={setExtras}
          onDueDate={date.use}
        />
      )}

      {dateError && (
        <div className="todos-date-error" role="alert">
          {dateError}
        </div>
      )}
    </div>
  );
}
