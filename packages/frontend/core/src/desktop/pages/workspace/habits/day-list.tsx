import {
  currentStreak,
  dayOf,
  dayShare,
  daysLabel,
  type Habit,
  partOfDay,
  PARTS_OF_DAY,
  planOn,
} from '@affine/core/modules/habits';
import { WorkbenchLink } from '@affine/core/modules/workbench';
import { DoneIcon } from '@blocksuite/icons/rc';
import { assignInlineVars } from '@vanilla-extract/dynamic';

import * as styles from './day-list.css';
import type { OnTick } from './day-mark';
import { dayLabel, habitLink, timeLabel, WEEKDAYS } from './labels';
import { Streak } from './streak';

/** One day as a list: a row for every tick, by part of the day. For narrow windows and phones. */
export const DayList = ({
  habits,
  week,
  day,
  today,
  onDay,
  onTick,
}: {
  habits: readonly Habit[];
  week: string[];
  day: string;
  today: string;
  onDay: (date: string) => void;
  onTick: OnTick;
}) => {
  const rows = habits
    .flatMap(habit => {
      const { all, times } = dayOf(habit, day, today);
      return all.map(tick => ({
        habit,
        ...tick,
        counts: times.includes(tick),
      }));
    })
    .sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
  const free = habits.filter(
    habit => planOn(habit, day) && !dayOf(habit, day, today).all.length
  );

  return (
    <div className={styles.root}>
      <div className={styles.days}>
        {week.map((date, i) => {
          const { done, due } = dayShare(habits, date, today);
          const state = due ? `, ${done} of ${due} done` : '';
          return (
            <button
              key={date}
              type="button"
              className={styles.day}
              disabled={date > today}
              aria-pressed={date === day}
              aria-label={`${dayLabel(date)}${date > today ? '' : state}`}
              onClick={() => onDay(date)}
            >
              {WEEKDAYS[i]}
              <span
                className={styles.ring}
                style={assignInlineVars({
                  [styles.share]: `${due ? (100 * done) / due : 0}%`,
                })}
              >
                <span className={styles.date}>{Number(date.slice(8))}</span>
              </span>
            </button>
          );
        })}
      </div>
      {PARTS_OF_DAY.map(part => {
        const own = rows.filter(row => partOfDay(row.time) === part);
        if (!own.length) return null;
        const due = own.filter(row => row.counts);
        return (
          <section key={part} aria-label={part} className={styles.group}>
            <h3 className={styles.groupTitle}>
              {part}
              {due.length ? (
                <span>
                  {due.filter(row => row.done).length}/{due.length}
                </span>
              ) : null}
            </h3>
            {own.map(({ habit, time, done }) => (
              <div key={`${habit.id} ${time}`} className={styles.row}>
                <button
                  type="button"
                  className={styles.tick}
                  aria-pressed={done}
                  aria-label={`${habit.name}, ${timeLabel(time)}, ${dayLabel(day)}`}
                  onClick={() => onTick(habit, day, time, !done)}
                >
                  <span data-done={done || undefined}>
                    {done ? <DoneIcon /> : null}
                  </span>
                </button>
                <WorkbenchLink to={habitLink(habit.id)} className={styles.link}>
                  <span className={styles.name}>{habit.name}</span>
                  <span className={styles.about}>
                    {[
                      time === 'any' ? '' : time,
                      daysLabel(planOn(habit, day)?.days ?? ''),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </WorkbenchLink>
                <Streak days={currentStreak(habit, today)} />
              </div>
            ))}
          </section>
        );
      })}
      {free.length ? (
        <p className={styles.free}>
          Not scheduled: {free.map(habit => habit.name).join(', ')}
        </p>
      ) : null}
    </div>
  );
};
