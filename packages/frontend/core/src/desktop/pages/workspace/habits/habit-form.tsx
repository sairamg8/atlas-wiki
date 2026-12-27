import { Button, IconButton, Modal, useConfirmModal } from '@affine/component';
import {
  daysLabel,
  EVERY_DAY,
  type Habit,
  type HabitDraft,
  isDays,
  isTime,
  sortedTimes,
} from '@affine/core/modules/habits';
import { CloseIcon, PlusIcon } from '@blocksuite/icons/rc';
import { get, isEqual, pickBy } from 'lodash-es';
import { useId, useState } from 'react';

import { Choice } from './habit-choice';
import * as styles from './habit-form.css';
import { WEEKDAYS } from './labels';

const NEW_TIMES = ['09:00', '14:00', '21:00', '12:00', '18:00', '07:00'];
const LEADS: [number | null, string][] = [
  [null, 'No reminder'],
  [0, 'At the time'],
  [5, '5 min before'],
  [10, '10 min before'],
  [15, '15 min before'],
  [30, '30 min before'],
  [60, '1 hour before'],
];
const EVERY: [number | null, string][] = [
  [null, 'Only once'],
  ...[5, 10, 15, 30].map((min): [number, string] => [
    min,
    `Every ${min} min until ticked`,
  ]),
];

export function draftOf(habit: Habit | null): HabitDraft {
  if (!habit) {
    return {
      name: '',
      notes: '',
      days: EVERY_DAY,
      times: [{ time: '09:00' }],
      leadMin: 0,
      everyMin: null,
    };
  }
  // The newest one: it can start tomorrow.
  const plan = habit.plans.at(-1);
  return {
    name: habit.name,
    notes: habit.notes,
    days: plan?.days ?? EVERY_DAY,
    times: (plan?.times ?? []).map(time => ({ time, was: time })),
    leadMin: habit.leadMin,
    everyMin: habit.everyMin,
  };
}

/** What the form will do, in one or two sentences. */
export function summaryOf({ times, leadMin, everyMin }: HabitDraft): string {
  const list = sortedTimes(times.map(t => t.time).filter(isTime));
  const ticks =
    list.length > 1
      ? `${list.length} ticks a day, one for each time. `
      : 'One tick a day. ';
  if (!list.length) return `${ticks}Without a time there is no reminder.`;
  if (leadMin === null) return `${ticks}No reminder.`;
  const when =
    list.length > 1
      ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`
      : list[0];
  const again = everyMin
    ? `, then every ${everyMin} min until you tick it`
    : '';
  return `${ticks}Rings ${leadMin ? `${leadMin} min before` : 'at'} ${when}${again}.`;
}

export const HabitForm = ({
  habit,
  onSave,
  onClose,
}: {
  /** Null: a new one. */
  habit: Habit | null;
  /** `changed` has the parts of `draft` that the user changed. */
  onSave: (draft: HabitDraft, changed: Partial<HabitDraft>) => void;
  onClose: () => void;
}) => {
  const id = useId();
  const [opener] = useState(() => document.activeElement);
  const [start] = useState(() => draftOf(habit));
  const [draft, setDraft] = useState(start);
  const change = (part: Partial<HabitDraft>) =>
    setDraft(old => ({ ...old, ...part }));
  const { name, days, times, leadMin, everyMin, notes } = draft;

  const canSave =
    name.trim() !== '' && isDays(days) && times.every(t => isTime(t.time));
  const save = () => {
    if (!canSave) return;
    onSave(
      draft,
      pickBy(draft, (part, key) => !isEqual(part, get(start, key)))
    );
    onClose();
  };
  const isChanged = !isEqual(draft, start);
  const { openConfirmModal } = useConfirmModal();
  const leave = () =>
    isChanged
      ? openConfirmModal({
          title: 'Discard changes?',
          cancelText: 'Keep editing',
          confirmText: 'Discard',
          confirmButtonOptions: { variant: 'error' },
          onConfirm: onClose,
        })
      : onClose();
  const addTime = () => {
    const free = NEW_TIMES.find(time => !times.some(t => t.time === time));
    change({ times: [...times, { time: free ?? '' }] });
  };
  const count = new Set(times.map(t => t.time)).size;

  return (
    <Modal
      open
      onOpenChange={leave}
      width={520}
      title={habit ? 'Edit habit' : 'New habit'}
      // A press next to the form must not throw away what was typed.
      persistent={isChanged}
      contentOptions={{
        'aria-describedby': undefined,
        onCloseAutoFocus: event => {
          if (opener instanceof HTMLButtonElement && opener.isConnected) {
            event.preventDefault();
            opener.focus();
          }
        },
        // Escape, and Back on Android. While nothing is typed it closes by itself.
        onEscapeKeyDown: isChanged ? leave : undefined,
      }}
    >
      <div className={styles.form}>
        <label className={styles.field}>
          <span className={styles.label}>Name</span>
          <input
            type="text"
            className={styles.input}
            value={name}
            autoFocus={!habit}
            onChange={e => change({ name: e.target.value })}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) save();
            }}
          />
        </label>

        <div role="group" aria-labelledby={`${id}days`}>
          <div className={styles.labels}>
            <span id={`${id}days`} className={styles.label}>
              Days
            </span>
            {isDays(days) ? daysLabel(days) : 'Choose a day'}
          </div>
          <div className={styles.days}>
            {WEEKDAYS.map((weekday, i) => (
              <button
                key={weekday}
                type="button"
                className={styles.day}
                aria-pressed={days[i] === '1'}
                onClick={() =>
                  change({
                    days:
                      days.slice(0, i) +
                      (days[i] === '1' ? '0' : '1') +
                      days.slice(i + 1),
                  })
                }
              >
                {weekday}
              </button>
            ))}
          </div>
        </div>

        <div role="group" aria-labelledby={`${id}times`}>
          <div className={styles.labels}>
            <span id={`${id}times`} className={styles.label}>
              Times
            </span>
            {count === 0
              ? 'Any time'
              : count === 1
                ? 'Once a day'
                : `${count} times a day`}
          </div>
          <div className={styles.times}>
            {times.map((row, i) => (
              <span key={i} className={styles.time}>
                <input
                  type="time"
                  aria-label={`Time ${i + 1}`}
                  className={styles.timeInput}
                  value={row.time}
                  onChange={e => {
                    const time = e.target.value;
                    change({
                      times: times.map((t, n) =>
                        n === i ? { ...t, time } : t
                      ),
                    });
                  }}
                />
                <IconButton
                  size="16"
                  icon={<CloseIcon />}
                  aria-label={`Remove ${row.time}`}
                  onClick={() =>
                    change({ times: times.filter((_, n) => n !== i) })
                  }
                />
              </span>
            ))}
            <button type="button" className={styles.addTime} onClick={addTime}>
              <PlusIcon />
              Add time
            </button>
          </div>
        </div>

        {times.length ? (
          <div className={styles.choices}>
            <Choice
              label="Reminder"
              options={LEADS}
              value={leadMin}
              onChange={leadMin => change({ leadMin })}
            />
            {leadMin === null ? null : (
              <Choice
                label="Ring again"
                options={EVERY}
                value={everyMin}
                onChange={everyMin => change({ everyMin })}
              />
            )}
          </div>
        ) : null}

        <label className={styles.field}>
          <span className={styles.label}>Notes</span>
          <textarea
            rows={2}
            placeholder="Optional"
            className={styles.input}
            value={notes}
            onChange={e => change({ notes: e.target.value })}
          />
        </label>

        <p className={styles.summary}>{summaryOf(draft)}</p>

        <div className={styles.buttons}>
          <Button size="large" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="large"
            variant="primary"
            disabled={!canSave}
            onClick={save}
          >
            {habit ? 'Save' : 'Add habit'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
