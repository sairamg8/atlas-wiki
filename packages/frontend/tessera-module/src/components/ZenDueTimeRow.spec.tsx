// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ZenDueTimeRow } from './ZenDueTimeRow';

const patch = vi.fn();
const show = (alertBeforeMin: number | null) =>
  void render(
    <ZenDueTimeRow
      draft={{
        id: 'a',
        dueDate: '2027-01-20',
        dueTime: '10:00',
        alertBeforeMin,
      }}
      patchDraft={patch}
    />
  );
const alert = () => screen.getByLabelText('Alert before time');

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});
afterEach(cleanup);

it.each([
  [null, 'No alert'],
  [0, 'At time'],
  [5, '5m before'],
  [10, '10m before'],
  [15, '15m before'],
  [30, '30m before'],
  [60, '1h before'],
  [45, 'Custom…'],
])('a reminder of %s minutes shows as "%s"', (minutes, label) => {
  show(minutes);
  expect(alert().textContent).toBe(label);
});

it('offers one hour, as the default reminder of the settings does', () => {
  show(null);
  fireEvent.click(alert());
  const hour = screen
    .getAllByRole('option', { hidden: true })
    .find(o => o.textContent === '1h before');
  fireEvent.click(hour!);
  expect(patch).toHaveBeenCalledWith({ alertBeforeMin: 60 });
});
