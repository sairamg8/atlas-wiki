import { workbenchRoutes } from '@affine/core/desktop/workbench-router';
import { matchRoutes } from 'react-router-dom';
import { expect, test } from 'vitest';

test('U6 /habits opens the page of Habits, not a doc with the name "habits"', () => {
  const match = matchRoutes([...workbenchRoutes], '/habits')?.at(-1);
  expect(match?.route.path).toBe('/habits');
  expect(match?.params).toEqual({});
});
