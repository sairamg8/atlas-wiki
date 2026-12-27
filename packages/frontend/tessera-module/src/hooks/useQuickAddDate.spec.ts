// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';

import { useQuickAddDate } from './useQuickAddDate';

it.each([
  ['2027-01-20', '2027-01-20'],
  ['2027-01-15', '2027-01-16'],
])('at midnight %s becomes %s', (picked, after) => {
  const { result, rerender } = renderHook(day => useQuickAddDate(day), {
    initialProps: '2027-01-15',
  });
  act(() => result.current.use(picked));
  rerender('2027-01-16');
  expect(result.current.dueDate).toBe(after);
  expect(result.current.draft).toBe(after);
});
