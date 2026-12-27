import {
  Button,
  IconButton,
  Loading,
  useConfirmModal,
} from '@affine/component';
import {
  dayShare,
  type Habit,
  HabitsService,
  weekOf,
} from '@affine/core/modules/habits';
import {
  ViewBody,
  ViewHeader,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import {
  ArrowLeftSmallIcon,
  ArrowRightSmallIcon,
  PlusIcon,
} from '@blocksuite/icons/rc';
import { shiftLocalIsoDate } from '@tessera/core';
import { useLocalDayKey } from '@tessera/module/hooks/useLocalDayKey';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { colors } from './colors.css';
import { DayList } from './day-list';
import type { OnTick } from './day-mark';
import { HabitDetail } from './detail';
import { HabitForm } from './habit-form';
import * as styles from './index.css';
import { dayLabel, shortDate } from './labels';
import { useNarrow } from './use-narrow';
import { WeekTable } from './week-table';
import { Year } from './year';

/** Atlas: the Habits screen. `/habits` is all of them, `/habits?habit=<id>` one. */
export const Component = () => {
  const service = useService(HabitsService);
  const workbench = useService(WorkbenchService).workbench;
  const habits = useLiveData(service.habits$);
  const loading = useLiveData(service.isLoading$);
  const { openConfirmModal } = useConfirmModal();
  const today = useLocalDayKey();
  const [searchParams] = useSearchParams();
  // One that is gone or was never there shows all of them.
  const open = habits.find(habit => habit.id === searchParams.get('habit'));
  const [form, setForm] = useState<'new' | { id: string } | null>(null);
  const editing =
    form && form !== 'new' ? habits.find(habit => habit.id === form.id) : null;

  const onTick: OnTick = useCallback(
    (habit, date, time, done) => service.tick(habit.id, date, time, done),
    [service]
  );
  const onNew = () => setForm('new');
  const onDelete = (habit: Habit) =>
    openConfirmModal({
      title: `Delete "${habit.name}"?`,
      description:
        'All its ticks are deleted too, on every device. This cannot be undone.',
      confirmText: 'Delete',
      confirmButtonOptions: { variant: 'error' },
      onConfirm: () => {
        service.remove(habit.id);
        workbench.open('/habits', { replaceHistory: true });
      },
    });

  return (
    <>
      <ViewTitle title={open?.name || 'Habits'} />
      <ViewIcon icon="habits" />
      <ViewHeader>
        <div className={styles.header}>
          <span className={styles.headerTitle}>Habits</span>
          <Button
            variant="primary"
            prefix={<PlusIcon />}
            onClick={onNew}
            data-testid="habit-new"
          >
            New habit
          </Button>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={`${colors} ${styles.body}`} data-testid="habits-page">
          {loading ? (
            <div className={styles.message} role="status">
              <Loading size={24} />
              Loading habits
            </div>
          ) : open ? (
            <HabitDetail
              key={open.id}
              habit={open}
              today={today}
              onTick={onTick}
              onEdit={() => setForm({ id: open.id })}
              onDelete={() => onDelete(open)}
            />
          ) : habits.length ? (
            <AllHabits habits={habits} today={today} onTick={onTick} />
          ) : (
            <div className={styles.message}>
              <h1 className={styles.title}>No habits yet</h1>
              <p>
                Add something you want to do again and again, such as a walk or
                a medicine.
              </p>
              <Button variant="primary" size="large" onClick={onNew}>
                New habit
              </Button>
            </div>
          )}
        </div>
      </ViewBody>
      {form === 'new' || editing ? (
        <HabitForm
          key={editing?.id ?? 'new'}
          habit={editing ?? null}
          onSave={(draft, changed) =>
            editing
              ? service.edit(editing.id, changed, today)
              : service.add(draft, today)
          }
          onClose={() => setForm(null)}
        />
      ) : null}
    </>
  );
};

const AllHabits = ({
  habits,
  today,
  onTick,
}: {
  habits: Habit[];
  today: string;
  onTick: OnTick;
}) => {
  const [ref, narrow] = useNarrow(746);
  // Follows today at midnight until another day is picked.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const pick = (date: string) => setPicked(date < today ? date : null);
  const week = weekOf(day);
  const isThisWeek = week.includes(today);
  // The table shows a whole week; only the list is about one day.
  const shown = narrow ? day : isThisWeek ? today : null;
  const { done, due } = dayShare(habits, shown ?? day, today);

  return (
    <div ref={ref} className={styles.page}>
      <section
        aria-label={isThisWeek ? 'This week' : 'Week'}
        className={narrow ? undefined : styles.card}
      >
        <div className={styles.weekHeader}>
          <h1 className={styles.title}>
            {shown ? dayLabel(shown) : `Week of ${shortDate(week[0])}`}
          </h1>
          {shown && due ? (
            <span className={styles.badge}>
              {done} of {due} done
            </span>
          ) : null}
          <span className={styles.weekSwitch}>
            <IconButton
              size="24"
              icon={<ArrowLeftSmallIcon />}
              aria-label="Previous week"
              onClick={() => pick(shiftLocalIsoDate(day, -7))}
            />
            {shortDate(week[0])} to {shortDate(week[6])}
            <IconButton
              size="24"
              icon={<ArrowRightSmallIcon />}
              aria-label="Next week"
              disabled={isThisWeek}
              onClick={() => pick(shiftLocalIsoDate(day, 7))}
            />
          </span>
        </div>
        {narrow ? (
          <DayList
            habits={habits}
            week={week}
            day={day}
            today={today}
            onDay={pick}
            onTick={onTick}
          />
        ) : (
          <WeekTable
            habits={habits}
            week={week}
            today={today}
            onTick={onTick}
          />
        )}
      </section>
      <Year
        title="All habits"
        habits={habits}
        year={day.slice(0, 4)}
        today={today}
      />
    </div>
  );
};
