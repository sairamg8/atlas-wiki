import { observeResize } from '@affine/component';
import {
  dayShare,
  type Habit,
  levelOf,
  nextDate,
  weekdayOf,
} from '@affine/core/modules/habits';
import { cssVarV2 } from '@toeverything/theme/v2';
import { useDeferredValue, useLayoutEffect, useMemo, useRef } from 'react';

import { doneColor } from './colors.css';
import * as styles from './index.css';
import { shortDate } from './labels';

const LEVELS = [0, 1, 2, 3, 4];
const levelColor = (level: number) =>
  `color-mix(in srgb, ${doneColor} ${[0, 28, 52, 76, 100][level]}%, ${cssVarV2.layer.background.secondary})`;

/** The share of ticks done on each day of a year. */
export const Year = ({
  title,
  habits,
  year,
  today,
}: {
  title: string;
  habits: readonly Habit[];
  year: string;
  today: string;
}) => {
  // A tick shows at once, the map right after it.
  const counted = useDeferredValue(habits);
  const days = useMemo(() => {
    const out = [];
    for (
      let date = `${year}-01-01`;
      date.startsWith(year);
      date = nextDate(date)
    ) {
      const share =
        date > today ? { done: 0, due: 0 } : dayShare(counted, date, today);
      out.push({ date, ...share, level: levelOf(share) });
    }
    return out;
  }, [counted, today, year]);
  // In a narrow window the map scrolls. It opens with today in view.
  const scroll = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box) return;
    const showToday = () => {
      const cell = todayRef.current;
      if (cell)
        box.scrollLeft =
          cell.offsetLeft + cell.offsetWidth - box.offsetLeft - box.clientWidth;
    };
    showToday();
    return observeResize(box, showToday);
  }, [today]);
  const full = days.filter(day => day.level === 4).length;
  // The first column starts on a Monday, so January 1 is not always in the first row.
  const offset = weekdayOf(days[0].date);

  return (
    <section aria-label={`${title}, ${year}`} className={styles.year}>
      <div className={styles.yearHeader}>
        <h2 className={styles.title}>
          {title}, {year}
        </h2>
        <span className={styles.badge}>
          {full} full {full === 1 ? 'day' : 'days'}
        </span>
      </div>
      <div ref={scroll} className={styles.yearScroll}>
        <div
          role="img"
          aria-label={`${full} full days in ${year}`}
          className={styles.yearGrid}
        >
          {days.map(({ date, done, due, level }, i) => (
            <span
              key={date}
              ref={date === today ? todayRef : undefined}
              title={`${shortDate(date)}${due ? `: ${done} of ${due}` : ''}`}
              className={styles.yearDay}
              style={{
                gridRow: 2 + ((i + offset) % 7),
                gridColumn: 1 + Math.floor((i + offset) / 7),
                backgroundColor: levelColor(level),
              }}
            />
          ))}
          {days
            .filter(({ date }) => date.endsWith('-01'))
            .map(({ date }) => (
              <span
                key={`${date} name`}
                className={styles.yearMonth}
                style={{
                  gridColumn:
                    1 +
                    Math.floor(
                      (days.findIndex(d => d.date === date) + offset) / 7
                    ),
                }}
              >
                {shortDate(date).slice(0, 3)}
              </span>
            ))}
        </div>
      </div>
      <div aria-hidden="true" className={styles.yearLegend}>
        None
        {LEVELS.map(level => (
          <span key={level} style={{ backgroundColor: levelColor(level) }} />
        ))}
        All
      </div>
    </section>
  );
};
