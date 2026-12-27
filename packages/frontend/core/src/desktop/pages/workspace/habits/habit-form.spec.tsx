/**
 * @vitest-environment happy-dom
 */
import { EVERY_DAY, readHabit } from '@affine/core/modules/habits';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@affine/component', () => import('./test-parts'));
vi.mock('@affine/core/modules/db', () => ({}));
vi.mock('@affine/core/modules/workspace', () => ({}));

import { HabitForm, summaryOf } from './habit-form';

const medicine = readHabit({
  id: 'med',
  name: 'Medicine',
  notes: 'with water',
  leadMin: 0,
  everyMin: 10,
  'plan:2026-12-01': { days: EVERY_DAY, times: ['09:00', '21:00'] },
});

const onSave = vi.fn();
const onClose = vi.fn();
const show = (habit = null as typeof medicine | null) =>
  render(<HabitForm habit={habit} onSave={onSave} onClose={onClose} />);
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

afterEach(() => {
  cleanup();
  onSave.mockClear();
  onClose.mockClear();
});

test('adds a habit with several times and a reminder that rings again', () => {
  show();
  type('Name', 'Medicine');
  press('Add time');
  press('Add time');
  type('Time 2', '15:30');
  type('Ring again', '10');
  screen.getByText(
    '3 ticks a day, one for each time. Rings at 09:00, 15:30 and 21:00, then every 10 min until you tick it.'
  );
  press('Add habit');
  expect(onSave.mock.calls[0][0]).toEqual({
    name: 'Medicine',
    notes: '',
    days: EVERY_DAY,
    times: [{ time: '09:00' }, { time: '15:30' }, { time: '21:00' }],
    leadMin: 0,
    everyMin: 10,
  });
  expect(onClose).toHaveBeenCalledOnce();
});

test('P6 no name, no day or an empty time: nothing can be saved', () => {
  show();
  const canSave = () => !(button('Add habit') as HTMLButtonElement).disabled;
  expect(canSave()).toBe(false);
  type('Name', '   ');
  expect(canSave()).toBe(false);
  fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Enter' });
  expect(onSave).not.toHaveBeenCalled();
  type('Name', 'Walk');
  expect(canSave()).toBe(true);
  type('Time 1', '');
  expect(canSave()).toBe(false);
  press('Remove');
  expect(canSave()).toBe(true);
  screen.getByText('One tick a day. Without a time there is no reminder.');
  expect(screen.queryByLabelText('Reminder')).toBeNull();
  for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    press(day);
  screen.getByText('Choose a day');
  expect(canSave()).toBe(false);
});

test('P4 an edit says which time was moved', () => {
  show(medicine);
  type('Time 1', '09:30');
  press('Save');
  expect(onSave.mock.calls[0][0]).toMatchObject({
    name: 'Medicine',
    notes: 'with water',
    times: [
      { time: '09:30', was: '09:00' },
      { time: '21:00', was: '21:00' },
    ],
  });
});

test('a press next to the form closes it only while nothing is typed', () => {
  show(medicine);
  const stays = () => screen.getByRole('dialog').dataset.persistent;
  expect(stays()).toBe('false');
  type('Name', 'Vitamins');
  expect(stays()).toBe('true');
  type('Name', 'Medicine');
  expect(stays()).toBe('false');
});

test('the summary tells every kind of reminder', () => {
  const draft = {
    name: '',
    notes: '',
    days: EVERY_DAY,
    times: [{ time: '09:00' }],
    leadMin: 10,
    everyMin: null,
  };
  expect(summaryOf(draft)).toBe('One tick a day. Rings 10 min before 09:00.');
  expect(summaryOf({ ...draft, leadMin: null })).toBe(
    'One tick a day. No reminder.'
  );
});
