// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { Checkbox } from './checkbox';

afterEach(cleanup);

test('a disabled checkbox cannot be reached with the keyboard', () => {
  render(<Checkbox checked={false} disabled />);
  expect(screen.getByTestId<HTMLInputElement>('affine-checkbox').disabled).toBe(
    true
  );
});
