import { Menu, MenuItem } from '@affine/component';
import { dayOf, type DayState, type Habit } from '@affine/core/modules/habits';
import { CloseIcon, DoneIcon } from '@blocksuite/icons/rc';
import type { ReactNode } from 'react';

import * as styles from './day-mark.css';
import { dayLabel, timeLabel } from './labels';

export type OnTick = (
  habit: Habit,
  date: string,
  time: string,
  done: boolean
) => void;

const WORDS: Record<DayState, string> = {
  done: 'done',
  part: 'partly done',
  open: 'to do',
  missed: 'missed',
  none: 'not scheduled',
  later: 'later',
};

/**
 * One habit on one day. A press ticks it. With several times a day it opens the list of them.
 */
export const DayMark = ({
  habit,
  date,
  today,
  onTick,
  number,
}: {
  habit: Habit;
  date: string;
  today: string;
  onTick: OnTick;
  /** Shown instead of the symbols, in the month. */
  number?: number;
}) => {
  const day = dayOf(habit, date, today);
  const count = `${day.done}/${day.times.length}`;
  const label = `${habit.name}, ${dayLabel(date)}, ${
    day.state === 'part'
      ? `${count} done`
      : day.state === 'none' && day.all.length
        ? 'does not count'
        : WORDS[day.state]
  }`;
  const symbols: Record<DayState, ReactNode> = {
    done: <DoneIcon />,
    part: count,
    open: null,
    missed: <CloseIcon />,
    none: null,
    later: null,
  };
  const mark = (
    <span
      className={styles.mark}
      data-state={day.state}
      data-number={number !== undefined || undefined}
      data-today={date === today || undefined}
    >
      {number ?? symbols[day.state]}
    </span>
  );

  if (!day.all.length || date > today) {
    return (
      <span role="img" aria-label={label} className={styles.still}>
        {mark}
      </span>
    );
  }
  if (day.all.length === 1) {
    const [{ time, done }] = day.all;
    return (
      <button
        type="button"
        className={styles.button}
        aria-pressed={done}
        aria-label={label}
        onClick={() => onTick(habit, date, time, !done)}
      >
        {mark}
      </button>
    );
  }
  return (
    <Menu
      items={day.all.map(({ time, done }) => (
        <MenuItem
          key={time}
          checked={done}
          onSelect={event => {
            // The list stays open for the other times.
            event.preventDefault();
            onTick(habit, date, time, !done);
          }}
        >
          {timeLabel(time)}
        </MenuItem>
      ))}
    >
      <button type="button" className={styles.button} aria-label={label}>
        {mark}
      </button>
    </Menu>
  );
};
