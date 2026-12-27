import { isValidIsoDate, type TodoRepeat } from '@tessera/core';

/** "Every day", "Every Friday", "Monthly on day 15": the rule as it applies to this due date. */
export function repeatLabel(
  repeat: TodoRepeat,
  dueDate: string | null | undefined
): string {
  if (repeat === 'daily') return 'Every day';
  if (repeat === 'weekdays') return 'Every weekday';
  if (!isValidIsoDate(dueDate))
    return repeat === 'weekly' ? 'Every week' : 'Every month';
  const [y, m, d] = dueDate.split('-').map(Number) as [number, number, number];
  if (repeat === 'monthly') return `Monthly on day ${d}`;
  const weekday = new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long',
  });
  return `Every ${weekday}`;
}
