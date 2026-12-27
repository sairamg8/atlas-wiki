import { Button, IconButton } from '@affine/component';
import {
  bestStreak,
  currentStreak,
  dayOf,
  daysLabel,
  type Habit,
  percentOf,
  recentShare,
  weekdayOf,
} from '@affine/core/modules/habits';
import { FlameIcon } from '@affine/core/modules/habits/icons';
import { WorkbenchLink } from '@affine/core/modules/workbench';
import {
  ArrowLeftSmallIcon,
  ArrowRightSmallIcon,
  DeleteIcon,
  DoneIcon,
  EditIcon,
} from '@blocksuite/icons/rc';
import { type ReactNode, useState } from 'react';

import { DayMark, type OnTick } from './day-mark';
import * as styles from './detail.css';
import { monthLabel, timeLabel, WEEKDAYS } from './labels';
import { Year } from './year';

/** "2026-12" and a number of months to "2026-11". */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + by)).toISOString().slice(0, 7);
}

const daysIn = (month: string) => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
};

/** One habit: numbers, a month to correct ticks in, the year, and its settings. */
export const HabitDetail = ({
  habit,
  today,
  onTick,
  onEdit,
  onDelete,
}: {
  habit: Habit;
  today: string;
  onTick: OnTick;
  onEdit: () => void;
  onDelete: () => void;
}) => {
  // Follows today into the next month until another one is picked.
  const [picked, setPicked] = useState<string | null>(null);
  const thisMonth = today.slice(0, 7);
  const month = picked ?? thisMonth;
  const show = (by: number) => {
    const next = shiftMonth(month, by);
    setPicked(next < thisMonth ? next : null);
  };

  const current = currentStreak(habit, today);
  const rate = percentOf(recentShare(habit, today));
  const day = dayOf(habit, today, today);
  // The newest one: it can start tomorrow.
  const plan = habit.plans.at(-1);
  const { leadMin, everyMin } = habit;
  const reminder =
    !plan?.times.length || leadMin === null
      ? 'None'
      : (leadMin ? `${leadMin} min before` : 'At the time') +
        (everyMin ? `, then every ${everyMin} min until ticked` : '');

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <WorkbenchLink
          to="/habits"
          aria-label="All habits"
          className={styles.back}
        >
          <ArrowLeftSmallIcon />
        </WorkbenchLink>
        <h1 className={styles.name}>{habit.name}</h1>
        <Button prefix={<EditIcon />} onClick={onEdit}>
          Edit
        </Button>
        <IconButton
          size="20"
          icon={<DeleteIcon />}
          aria-label="Delete habit"
          onClick={onDelete}
        />
      </header>

      {day.times.length ? (
        <section aria-label="Today" className={styles.today}>
          {day.times.map(({ time, done }) => (
            <Button
              key={time}
              size="large"
              variant={done ? 'secondary' : 'primary'}
              prefix={done ? <DoneIcon /> : undefined}
              aria-pressed={done}
              onClick={() => onTick(habit, today, time, !done)}
            >
              {day.times.length === 1 ? 'Done today' : timeLabel(time)}
            </Button>
          ))}
        </section>
      ) : null}

      <div className={styles.numbers}>
        <Fact label="In a row">
          <span className={styles.flame} data-none={!current || undefined}>
            <FlameIcon />
          </span>
          {current}
        </Fact>
        <Fact label="Best">{bestStreak(habit, today)}</Fact>
        <Fact label="Last 30 days">{rate === null ? '–' : `${rate}%`}</Fact>
      </div>

      <section aria-label={monthLabel(`${month}-01`)} className={styles.card}>
        <div className={styles.monthHeader}>
          <IconButton
            size="24"
            icon={<ArrowLeftSmallIcon />}
            aria-label="Previous month"
            onClick={() => show(-1)}
          />
          <h2 className={styles.monthName}>{monthLabel(`${month}-01`)}</h2>
          <IconButton
            size="24"
            icon={<ArrowRightSmallIcon />}
            aria-label="Next month"
            disabled={month === thisMonth}
            onClick={() => show(1)}
          />
        </div>
        <div className={styles.month}>
          {WEEKDAYS.map(name => (
            <span key={name} aria-hidden="true" className={styles.weekday}>
              {name}
            </span>
          ))}
          {Array.from({ length: daysIn(month) }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, '0')}`;
            return (
              <span
                key={date}
                style={i ? undefined : { gridColumn: weekdayOf(date) + 1 }}
              >
                <DayMark
                  habit={habit}
                  date={date}
                  today={today}
                  onTick={onTick}
                  number={i + 1}
                />
              </span>
            );
          })}
        </div>
      </section>

      <Year
        title="This habit"
        habits={[habit]}
        year={month.slice(0, 4)}
        today={today}
      />

      <dl className={styles.facts}>
        <Row label="Repeats">{plan ? daysLabel(plan.days) : '–'}</Row>
        <Row label="Times">{plan?.times.join(', ') || 'Any time'}</Row>
        <Row label="Reminder">{reminder}</Row>
        {habit.notes ? <Row label="Notes">{habit.notes}</Row> : null}
      </dl>
    </div>
  );
};

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={styles.number}>
    <div className={styles.value}>{children}</div>
    <div className={styles.label}>{label}</div>
  </div>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={styles.fact}>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);
