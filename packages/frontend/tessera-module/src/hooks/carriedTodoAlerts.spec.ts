// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  nextRepeatDate,
  rollOverOverdueItems,
  toLocalIsoDate,
  type TesseraItem,
  type TesseraSnapshot,
  type TodoRepeat,
} from '@tessera/core';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  isRinging,
  type NativeTaskReminder,
  snoozeTodo,
  upcomingTaskReminders,
} from '../services/taskReminders';
import { useItemUpdate } from './useItemUpdate';
import { useReminderActions } from './useReminderActions';

// Friday 15 January 2027 is the day the user chose.
const at = (day: number, h: number, m = 0) =>
  new Date(2027, 0, day, h, m).getTime();
const iso = (day: number) => toLocalIsoDate(at(day, 12));
const RULES: (TodoRepeat | null)[] = [
  null,
  'daily',
  'weekdays',
  'weekly',
  'monthly',
];
const CARRIED = [0, 1, 2, 5];
const todo = (over: Partial<TesseraItem> = {}) =>
  ({
    id: 'a',
    key: 'TES-1',
    title: 'Take medicine',
    status: 'todo',
    dueDate: iso(15),
    dueTime: '22:00',
    alertBeforeMin: 0,
    loggedMin: 0,
    updatedAt: 1,
    ...over,
  }) as TesseraItem;
const carryTo = (item: TesseraItem, day: number) =>
  rollOverOverdueItems([item], iso(day), at(day, 0)).items[0]!;
/** Atlas was opened on each morning up to `day`. */
function carried(over: Partial<TesseraItem>, day: number) {
  let item = todo(over);
  for (let d = 16; d <= day; d++) item = carryTo(item, d);
  return item;
}

let queue: object[];
const updates = vi.fn();
function start(item: TesseraItem) {
  const { result } = renderHook(() => {
    const [snapshot, setSnapshot] = useState({
      items: [item],
      sessions: [],
    } as unknown as TesseraSnapshot);
    const snapshotRef = useRef(snapshot);
    snapshotRef.current = snapshot;
    const update = useItemUpdate({
      prefs: {} as never,
      snapshotRef,
      activeFocusRef: useRef(null),
      setActiveFocus: vi.fn(),
      setSnapshot,
      showToast: vi.fn(),
    });
    const updateItem: typeof update = (...args) => {
      updates(...args);
      update(...args);
    };
    useReminderActions({ storageHydrated: true, snapshotRef, updateItem });
    return { item: snapshot.items[0]!, updateItem };
  });
  return result;
}
const press = (day: number, action: 'done' | 'snooze' = 'done') => ({
  id: `a|${iso(day)}|22:00|0`,
  action,
  ...(action === 'snooze' ? { untilMs: Date.now() + 10 * 60_000 } : {}),
});
const send = (...presses: object[]) => {
  queue.push(...presses);
  act(() =>
    (
      window as unknown as { __tesseraCheckReminderActions: () => void }
    ).__tesseraCheckReminderActions()
  );
};

beforeEach(() => {
  vi.useFakeTimers({ now: at(15, 8) });
  queue = [];
  (window as unknown as Record<string, unknown>).TesseraAndroid = {
    consumeReminderActionsJson: () => JSON.stringify(queue.splice(0)),
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  delete (window as unknown as Record<string, unknown>).TesseraAndroid;
});

for (const repeat of RULES)
  for (const days of CARRIED) {
    const last = 15 + days;
    const name = `${repeat ?? 'no repeat'}, carried ${days} days`;

    it(`${name}: rings on past midnight until it is done`, () => {
      const item = carried({ repeat, alertEveryMin: 5 }, last);
      const before = upcomingTaskReminders([item], at(last, 23, 59))[0]!;
      const next = carryTo(item, last + 1);
      const after = upcomingTaskReminders([next], at(last + 1, 0, 5))[0]!;
      expect(isRinging(next, at(last + 1, 0, 5))).toBe(true);
      // The same reminder, so the phone and the desktop keep its rhythm.
      expect([after.id, after.atMs]).toEqual([before.id, before.atMs]);
      expect(isRinging({ ...next, status: 'done' }, at(last + 1, 0, 5))).toBe(
        false
      );
    });

    it(`${name}: a snooze goes on past midnight`, () => {
      const item = carried({ repeat, dueTime: '23:55' }, last);
      const { items } = snoozeTodo(
        { items: [item] } as TesseraSnapshot,
        'a',
        at(last, 23, 56)
      );
      const next = carryTo(items[0]!, last + 1);
      expect(upcomingTaskReminders([next], at(last + 1, 0, 1))[0]!.atMs).toBe(
        at(last + 1, 0, 6)
      );
      expect(
        upcomingTaskReminders([next], at(last + 1, 0, 7)).filter(
          r => r.atMs < at(last + 1, 23, 55)
        )
      ).toEqual([]);
    });

    it(`${name}: Done on last night's notification leaves later dates open`, () => {
      vi.setSystemTime(at(last + 1, 8));
      const item = carried({ repeat, alertEveryMin: 5 }, last + 1);
      const app = start(item);
      send(press(last));
      const now = app.current.item;
      if (!repeat) return expect(now.status).toBe('done');
      expect(now.dueDate).toBe(nextRepeatDate(item, iso(last)));
      expect(isRinging(now, Date.now())).toBe(false);
      // Pressed once more, or an even older one: nothing more happens.
      send(press(last), press(last, 'snooze'), press(14));
      expect(app.current.item).toBe(now);
    });

    it(`${name}: Done on an old and a new notification in any order`, () => {
      const item = carried({ repeat }, last);
      const newest = last + 1;
      vi.setSystemTime(at(newest, 23));
      const results = [
        [press(last), press(newest)],
        [press(newest), press(last)],
        [press(newest), press(last, 'snooze')],
        [press(last, 'snooze'), press(newest)],
      ].map(presses => {
        updates.mockClear();
        const together = start(carryTo(item, newest));
        send(...presses);
        expect(updates).toHaveBeenCalledTimes(1);
        const oneByOne = start(carryTo(item, newest));
        for (const p of presses) send(p);
        const { status, dueDate, carriedFromDate } = together.current.item;
        expect(oneByOne.current.item).toMatchObject({ status, dueDate });
        return { status, dueDate, carriedFromDate };
      });
      expect(new Set(results.map(r => JSON.stringify(r))).size).toBe(1);
      if (repeat)
        expect(results[0]!.dueDate).toBe(nextRepeatDate(item, iso(newest)));
      else expect(results[0]!.status).toBe('done');
    });

    it(`${name}: completed, deleted or moved in the app, it stays quiet`, () => {
      vi.setSystemTime(at(last, 23));
      const item = carried({ repeat, alertEveryMin: 5 }, last);
      const quiet = (it: TesseraItem) =>
        upcomingTaskReminders([it], Date.now()).every(r => r.atMs > Date.now());
      expect(quiet(item)).toBe(false);
      expect(quiet({ ...item, deletedAt: 5 })).toBe(true);
      for (const patch of [{ status: 'done' }, { dueDate: iso(28) }] as const) {
        const app = start(item);
        act(() => app.current.updateItem('a', patch));
        const now = app.current.item;
        expect(quiet(now)).toBe(true);
        send(press(last), press(last, 'snooze'));
        expect(app.current.item).toBe(now);
      }
    });
  }

it('Done on two days of a daily todo and Snooze on the newest', () => {
  vi.setSystemTime(at(16, 23));
  const app = start(carried({ repeat: 'daily' }, 16));
  send(press(16, 'snooze'), press(15));
  expect(app.current.item).toMatchObject({
    dueDate: iso(16),
    carriedFromDate: null,
    snoozedUntil: at(16, 23, 10),
  });
});

it('Done on an alert from days ago leaves the ringing alert of last night', () => {
  vi.setSystemTime(at(18, 8));
  const app = start(carried({ repeat: 'daily', alertEveryMin: 5 }, 18));
  send(press(15));
  expect(app.current.item).toMatchObject({
    dueDate: iso(18),
    carriedFromDate: iso(16),
  });
  expect(isRinging(app.current.item, Date.now())).toBe(true);
});

it('tells the phone which alarms Done ends', () => {
  const since = (repeat: TodoRepeat | null) =>
    upcomingTaskReminders(
      [carried({ repeat, alertEveryMin: 5 }, 16)],
      at(16, 8)
    )
      .slice(0, 3)
      .map((r: NativeTaskReminder) => [r.id.split('|')[1], r.since]);
  expect(since(null)).toEqual([
    [iso(15), iso(15)],
    [iso(16), iso(15)],
  ]);
  expect(since('daily')).toEqual([15, 16].map(d => [iso(d), iso(d)]));
  expect(since('weekly')).toEqual([
    [iso(15), iso(15)],
    [iso(16), iso(15)],
  ]);
});

it('waits for today when Atlas was closed on the day before', () => {
  const ringing = (item: TesseraItem, h = 8) => isRinging(item, at(18, h));
  // Due on the 15th. Nobody planned an alarm for the 17th, so it was quiet that night.
  for (const repeat of [null, 'weekly', 'monthly'] as const) {
    const opened = carryTo(todo({ repeat, alertEveryMin: 5 }), 18);
    expect(ringing(opened)).toBe(false);
    expect(ringing(opened, 23)).toBe(true);
    // Atlas was open on the 17th: it goes on ringing.
    expect(ringing(carried({ repeat, alertEveryMin: 5 }, 18))).toBe(true);
  }
  // The alarms of a daily todo are planned ahead, also for the 17th.
  const daily = todo({ repeat: 'daily', alertEveryMin: 5 });
  expect(ringing(carryTo(daily, 18))).toBe(true);
});
