import {
  currentStreak,
  dayShare,
  daysLabel,
  type Habit,
  percentOf,
  recentShare,
} from '@affine/core/modules/habits';
import { WorkbenchLink } from '@affine/core/modules/workbench';

import { DayMark, type OnTick } from './day-mark';
import * as styles from './index.css';
import { habitLink, WEEKDAYS } from './labels';
import { Streak } from './streak';

/** "Every day · 09:00, 21:00", of the newest schedule: it can start tomorrow. */
export const scheduleLabel = (habit: Habit) => {
  const plan = habit.plans.at(-1);
  if (!plan) return '';
  return [daysLabel(plan.days), plan.times.join(', ')]
    .filter(Boolean)
    .join(' · ');
};

/** A row for each habit and a column for each day. */
export const WeekTable = ({
  habits,
  week,
  today,
  onTick,
}: {
  habits: readonly Habit[];
  week: string[];
  today: string;
  onTick: OnTick;
}) => (
  <div className={styles.tableScroll}>
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col" className={styles.nameColumn}>
            Habit
          </th>
          {week.map((date, i) => (
            <th
              scope="col"
              key={date}
              aria-current={date === today ? 'date' : undefined}
            >
              <span
                className={styles.columnDay}
                data-today={date === today || undefined}
              >
                {WEEKDAYS[i]}
                <b>{Number(date.slice(8))}</b>
              </span>
            </th>
          ))}
          <th scope="col">In a row</th>
          <th scope="col">Last 30 days</th>
        </tr>
      </thead>
      <tbody>
        {habits.map(habit => {
          const rate = percentOf(recentShare(habit, today));
          return (
            <tr key={habit.id}>
              <th scope="row" className={styles.nameColumn}>
                <WorkbenchLink
                  to={habitLink(habit.id)}
                  className={styles.habitLink}
                >
                  <span className={styles.habitName}>{habit.name}</span>
                  <span className={styles.habitSchedule}>
                    {scheduleLabel(habit)}
                  </span>
                </WorkbenchLink>
              </th>
              {week.map(date => (
                <td key={date}>
                  <DayMark
                    habit={habit}
                    date={date}
                    today={today}
                    onTick={onTick}
                  />
                </td>
              ))}
              <td>
                <Streak days={currentStreak(habit, today)} />
              </td>
              <td>{rate === null ? '–' : `${rate}%`}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" className={styles.nameColumn}>
            Done that day
          </th>
          {week.map(date => {
            const { done, due } = dayShare(habits, date, today);
            return (
              <td key={date}>{date > today || !due ? '' : `${done}/${due}`}</td>
            );
          })}
          <td />
          <td />
        </tr>
      </tfoot>
    </table>
  </div>
);
