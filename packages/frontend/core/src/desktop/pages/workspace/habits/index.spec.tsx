/**
 * @vitest-environment happy-dom
 */
import {
  EVERY_DAY,
  type HabitDraft,
  HabitsService,
  readHabit,
  tickKey,
} from '@affine/core/modules/habits';
import { WorkbenchService } from '@affine/core/modules/workbench';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { LiveData } from '@toeverything/infra';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const services = vi.hoisted(() => new Map<unknown, unknown>());
const confirm = vi.hoisted(() => vi.fn());
vi.mock('@affine/component', async () => ({
  ...(await import('./test-parts')),
  useConfirmModal: () => ({ openConfirmModal: confirm }),
}));
vi.mock('@affine/core/modules/db', () => ({}));
vi.mock('@affine/core/modules/workspace', () => ({}));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<object>()),
  useService: (token: unknown) => services.get(token),
}));
vi.mock('@affine/core/modules/workbench', () => {
  const Part = ({ children }: { children?: ReactNode }) => children;
  return {
    WorkbenchService: class {},
    ViewBody: Part,
    ViewHeader: Part,
    ViewIcon: () => null,
    ViewTitle: ({ title }: { title: string }) => (
      <span data-testid="tab-title">{title}</span>
    ),
    WorkbenchLink: ({ to, children, ...rest }: Record<string, unknown>) => (
      <a href={to as string} {...rest}>
        {children as ReactNode}
      </a>
    ),
  };
});

import { Component } from './index';

/** A Thursday. */
const NOW = new Date('2026-12-24T10:00').getTime();
const medicine = (fields: Record<string, unknown> = {}) =>
  readHabit({
    id: 'med',
    name: 'Medicine',
    leadMin: 0,
    'plan:2026-12-23': { days: EVERY_DAY, times: ['09:00', '21:00'] },
    ...fields,
  });
const walk = (fields: Record<string, unknown> = {}) =>
  readHabit({
    id: 'walk',
    name: 'Walk',
    'plan:2026-12-21': { days: '1111100', times: [] },
    ...fields,
  });

let service: ReturnType<typeof fakeService>;
const open = vi.fn();
const fakeService = () => ({
  habits$: new LiveData([medicine(), walk()]),
  isLoading$: new LiveData(false),
  add: vi.fn<(draft: HabitDraft, today: string) => void>(),
  edit: vi.fn<
    (id: string, change: Partial<HabitDraft>, today: string) => void
  >(),
  tick: vi.fn(),
  remove: vi.fn(),
});

function show(path = '/habits', width = 1000) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Component />
    </MemoryRouter>
  );
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.click(button(name));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'setInterval'] });
  service = fakeService();
  services.set(HabitsService, service);
  services.set(WorkbenchService, { workbench: { open } });
  open.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('all habits', () => {
  test('U1, U5 one press ticks a habit with one tick a day', () => {
    show();
    press('Walk, Thu, Dec 24, to do');
    expect(service.tick.mock.calls).toEqual([
      ['walk', '2026-12-24', 'any', true],
    ]);
    act(() =>
      service.habits$.next([
        walk({ [`done:${tickKey('2026-12-24', 'any')}`]: true }),
      ])
    );
    press('Walk, Thu, Dec 24, done');
    expect(service.tick).toHaveBeenLastCalledWith(
      'walk',
      '2026-12-24',
      'any',
      false
    );
  });

  test('U1 with several times a day the cell opens their list', () => {
    show();
    const list = button('Medicine, Thu, Dec 24, to do').nextElementSibling;
    const items = [...(list?.children ?? [])];
    expect(items.map(item => item.textContent)).toEqual(['09:00', '21:00']);
    fireEvent.click(items[1]);
    expect(service.tick.mock.calls).toEqual([
      ['med', '2026-12-24', '21:00', true],
    ]);
  });

  test('U2 later and free days are not buttons', () => {
    show();
    for (const name of [
      'Walk, Fri, Dec 25, later',
      'Walk, Sat, Dec 26, not scheduled',
      'Medicine, Tue, Dec 22, not scheduled',
    ]) {
      expect(screen.getByRole('img', { name })).toBeTruthy();
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(button('Walk, Tue, Dec 22, missed')).toBeTruthy();
  });

  test('D1 the page moves on at midnight', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Thu, Dec 24' })).toBeTruthy();
    act(() => void vi.advanceTimersByTime(14 * 3_600_000 + 1000));
    expect(screen.getByRole('heading', { name: 'Fri, Dec 25' })).toBeTruthy();
    expect(button('Walk, Fri, Dec 25, to do')).toBeTruthy();
    expect(button('Walk, Thu, Dec 24, missed')).toBeTruthy();
  });

  test('HA13 New Year refreshes the week, map and streak', () => {
    vi.setSystemTime(new Date('2023-12-31T23:59:58'));
    service.habits$.next([
      walk({
        'plan:2023-12-30': { days: EVERY_DAY, times: [] },
        'done:2023-12-30:any': true,
      }),
    ]);
    show();
    expect(screen.getByLabelText('1 in a row')).toBeTruthy();
    expect(screen.getByLabelText('1 full days in 2023')).toBeTruthy();
    act(() => void vi.advanceTimersByTime(3000));
    expect(screen.getByRole('heading', { name: 'Mon, Jan 1' })).toBeTruthy();
    expect(screen.getByText('Jan 1 to Jan 7')).toBeTruthy();
    expect(screen.getByLabelText('0 full days in 2024')).toBeTruthy();
    expect(screen.getByLabelText('0 in a row')).toBeTruthy();
  });

  test('earlier weeks and back, never into the future', () => {
    show();
    expect(button('Next week')).toHaveProperty('disabled', true);
    press('Previous week');
    expect(screen.getByText('Dec 14 to Dec 20')).toBeTruthy();
    press('Next week');
    expect(screen.getByText('Dec 21 to Dec 27')).toBeTruthy();
    expect(button('Next week')).toHaveProperty('disabled', true);
  });

  test('a narrow window shows one day, by part of the day', () => {
    show('/habits', 380);
    expect(screen.queryByRole('table')).toBeNull();
    const groups = screen
      .getAllByRole('region')
      .map(region => region.getAttribute('aria-label'));
    expect(groups).toEqual(
      expect.arrayContaining(['Morning', 'Evening', 'Any time'])
    );
    expect(groups).not.toContain('Afternoon');
    press('Medicine, 21:00, Thu, Dec 24');
    expect(service.tick).toHaveBeenCalledWith(
      'med',
      '2026-12-24',
      '21:00',
      true
    );
    expect(button(/^Fri, Dec 25/)).toHaveProperty('disabled', true);
    press('Wed, Dec 23, 0 of 3 done');
    expect(screen.getByRole('heading', { name: 'Wed, Dec 23' })).toBeTruthy();
  });

  test('Y5 says that it is loading, and only then that there are none', () => {
    service.habits$.next([]);
    service.isLoading$.next(true);
    show();
    expect(screen.getByRole('status').textContent).toBe('Loading habits');
    expect(screen.queryByText('No habits yet')).toBeNull();
    act(() => service.isLoading$.next(false));
    expect(screen.getByText('No habits yet')).toBeTruthy();
  });
});

describe('one habit', () => {
  test('L5 an open form keeps what another device changes meanwhile', () => {
    show('/habits?habit=med');
    press('Edit');
    const saved = () => service.edit.mock.lastCall;
    act(() =>
      service.habits$.next([
        medicine({
          name: 'Vitamins',
          leadMin: 30,
          'plan:2026-12-24': { days: '1111100', times: ['09:00', '21:00'] },
        }),
      ])
    );
    fireEvent.change(screen.getByLabelText('Notes'), {
      target: { value: 'with water' },
    });
    press('Save');
    expect(saved()).toEqual(['med', { notes: 'with water' }, '2026-12-24']);
  });

  test('L2 a schedule that starts tomorrow is shown and edited at once', () => {
    // Saved on a day that was finished already.
    const saved = medicine({
      'plan:2026-12-25': { days: '1111100', times: ['12:00'] },
    });
    service.habits$.next([saved, walk()]);
    show();
    expect(screen.getByText('Every weekday · 12:00')).toBeTruthy();
    cleanup();
    show('/habits?habit=med');
    expect(screen.getByText('12:00')).toBeTruthy();
    press('Edit');
    expect(screen.getByLabelText<HTMLInputElement>('Time 1').value).toBe(
      '12:00'
    );
  });

  test('U3 it goes back to all habits when the habit is deleted elsewhere', () => {
    show('/habits?habit=med');
    expect(screen.getByTestId('tab-title').textContent).toBe('Medicine');
    expect(screen.getByRole('heading', { name: 'Medicine' })).toBeTruthy();
    act(() => service.habits$.next([walk()]));
    expect(screen.getByTestId('tab-title').textContent).toBe('Habits');
    expect(screen.getByRole('table')).toBeTruthy();
  });

  test('U4 delete asks first and says that the ticks go too', () => {
    show('/habits?habit=med');
    press('Delete habit');
    const [question] = confirm.mock.calls[0];
    expect(question.title).toBe('Delete "Medicine"?');
    expect(question.description).toContain('All its ticks are deleted too');
    expect(service.remove).not.toHaveBeenCalled();
    question.onConfirm();
    expect(service.remove).toHaveBeenCalledWith('med');
    expect(open).toHaveBeenCalledWith('/habits', { replaceHistory: true });
  });

  test('an earlier month can be corrected, a later one not opened', () => {
    show('/habits?habit=walk');
    expect(button('Next month')).toHaveProperty('disabled', true);
    press('Walk, Mon, Dec 21, missed');
    expect(service.tick).toHaveBeenCalledWith(
      'walk',
      '2026-12-21',
      'any',
      true
    );
    press('Previous month');
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeTruthy();
  });
});
