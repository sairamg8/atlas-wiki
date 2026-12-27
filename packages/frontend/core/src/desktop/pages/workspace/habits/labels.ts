import { ANY_TIME } from '@affine/core/modules/habits';

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00`).toLocaleDateString('en', options);

/** "Thu, Dec 24" */
export const dayLabel = (date: string) =>
  format(date, { weekday: 'short', month: 'short', day: 'numeric' });
/** "Dec 24" */
export const shortDate = (date: string) =>
  format(date, { month: 'short', day: 'numeric' });
/** "December 2026" */
export const monthLabel = (date: string) =>
  format(date, { month: 'long', year: 'numeric' });

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const timeLabel = (time: string) =>
  time === ANY_TIME ? 'Any time' : time;

export const habitLink = (id: string) =>
  `/habits?habit=${encodeURIComponent(id)}`;
