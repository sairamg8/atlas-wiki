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

it('a half-typed time keeps the reminder, a cleared one does not', () => {
  show(10);
  patch.mockClear();
  const time = screen.getByLabelText('Due time');
  let badInput = true;
  Object.defineProperty(time, 'validity', { get: () => ({ badInput }) });
  fireEvent.change(time, { target: { value: '' } });
  expect(patch).not.toHaveBeenCalled();
  badInput = false;
  fireEvent.change(time, { target: { value: '11:00' } });
  fireEvent.change(time, { target: { value: '' } });
  expect(patch).toHaveBeenLastCalledWith({
    dueTime: null,
    alertBeforeMin: null,
  });
});
