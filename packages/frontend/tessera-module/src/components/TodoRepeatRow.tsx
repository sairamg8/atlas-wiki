import { AtlasSelect } from '@atlas/theme/AtlasSelect';
import {
  isWeekendIso,
  nextRepeatDate,
  TODO_REPEATS,
  type TesseraItem,
  type TodoRepeat,
} from '@tessera/core';
import { BellRing, Repeat } from 'lucide-react';

import { useLocalDayKey } from '../hooks/useLocalDayKey';
import { repeatLabel } from '../services/repeatLabel';

const RING_MINUTES = [5, 10, 15, 30];

const hasFixedDay = (repeat: TodoRepeat | null | undefined) =>
  repeat === 'weekly' || repeat === 'monthly';

/** Repeat rule and "ring until done", shared by the quick-add options and the Zen editor. */
export function TodoRepeatRow({
  draft,
  patchDraft,
}: {
  draft: Pick<
    TesseraItem,
    | 'dueDate'
    | 'carriedFromDate'
    | 'dueTime'
    | 'alertBeforeMin'
    | 'alertEveryMin'
    | 'repeat'
  >;
  patchDraft: (patch: Partial<TesseraItem>) => void;
}) {
  const todayIso = useLocalDayKey();
  const dueDate = draft.dueDate ?? todayIso;
  // A carried todo with a fixed day keeps it. A new rule counts from the due date on screen.
  const seriesDate =
    (hasFixedDay(draft.repeat) && draft.carriedFromDate) || dueDate;
  const every = draft.alertEveryMin;

  const setRepeat = (value: TodoRepeat | 'none') => {
    if (value === 'none') return patchDraft({ repeat: null, repeatDay: null });
    // "Every weekday" chosen on a Saturday starts on Monday.
    const first =
      value === 'weekdays' && isWeekendIso(dueDate)
        ? nextRepeatDate({ repeat: value, dueDate }, dueDate)
        : dueDate;
    patchDraft({
      repeat: value,
      repeatDay: null,
      ...(first !== draft.dueDate
        ? { dueDate: first, carriedFromDate: null }
        : hasFixedDay(value) && seriesDate === dueDate
          ? { carriedFromDate: null }
          : {}),
    });
  };

  return (
    <div className="zen-due-row">
      <span className="zen-due-label">
        <Repeat size={12} />
        <span>Repeat:</span>
      </span>
      <div className="zen-due-controls" style={{ flexWrap: 'wrap' }}>
        <AtlasSelect<TodoRepeat | 'none'>
          ariaLabel="Repeat"
          size="sm"
          value={draft.repeat ?? 'none'}
          onChange={setRepeat}
          options={[
            { value: 'none', label: 'Does not repeat' },
            ...TODO_REPEATS.map(value => ({
              value,
              label: repeatLabel(value, seriesDate),
            })),
          ]}
        />
        {draft.dueTime && draft.alertBeforeMin != null && (
          <span className="todo-ring-select">
            <BellRing size={12} aria-hidden="true" />
            <AtlasSelect
              ariaLabel="Ring again"
              size="sm"
              value={every ? String(every) : 'once'}
              onChange={value =>
                patchDraft({
                  alertEveryMin: value === 'once' ? null : Number(value),
                })
              }
              options={[
                { value: 'once', label: 'Ring once' },
                ...[...new Set([...RING_MINUTES, ...(every ? [every] : [])])]
                  .sort((a, b) => a - b)
                  .map(min => ({
                    value: String(min),
                    label: `Every ${min}m until done`,
                  })),
              ]}
            />
          </span>
        )}
      </div>
    </div>
  );
}
