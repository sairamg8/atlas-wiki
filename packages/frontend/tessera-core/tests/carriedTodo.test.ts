import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chosenDate,
  completeRepeating,
  createInitialSnapshot,
  mergeItems3Way,
  nextRepeatDate,
  occurrenceDate,
  rollOverOverdueItems,
  shiftLocalIsoDate,
  type ChecklistItem,
  type TesseraItem,
  type TodoRepeat,
} from '../src/index.ts';

// 2027-01-15 is a Friday.
const FRIDAY = '2027-01-15';
const REPEATS: TodoRepeat[] = ['daily', 'weekdays', 'weekly', 'monthly'];

function todo(over: Partial<TesseraItem> = {}): TesseraItem {
  return {
    ...createInitialSnapshot(1).items[0]!,
    id: 'a',
    title: 'Water plants',
    status: 'todo',
    dueDate: FRIDAY,
    carriedFromDate: null,
    items: undefined,
    deletedAt: undefined,
    updatedAt: 1,
    ...over,
  };
}
/** Atlas was opened on each of these many mornings. */
function carry(item: TesseraItem, days: number): TesseraItem {
  for (let i = 0; i < days; i++)
    item = rollOverOverdueItems([item], shiftLocalIsoDate(item.dueDate!, 1), 1)
      .items[0]!;
  return item;
}

for (const repeat of REPEATS)
  for (const days of [0, 1, 2, 5])
    test(`${repeat}, carried ${days} days: Done on an alert keeps every later date`, () => {
      const item = carry(todo({ repeat }), days);
      const today = item.dueDate!;
      for (
        let date = FRIDAY;
        date <= today;
        date = shiftLocalIsoDate(date, 1)
      ) {
        const after = { ...item, ...completeRepeating(item, today, date) };
        assert.equal(after.status, 'todo');
        assert.equal(chosenDate(after), nextRepeatDate(item, date));
        assert.ok(after.dueDate! >= today);
      }
    });

test("a weekly todo done from last week's alert is still open for this week", () => {
  const item = todo({ repeat: 'weekly' });
  const patch = completeRepeating(item, '2027-01-24', FRIDAY)!;
  assert.equal(patch.dueDate, '2027-01-24');
  assert.equal(patch.carriedFromDate, '2027-01-22');
});

test('a day in the carried span belongs to the last date of the series', () => {
  const of = (repeat: TodoRepeat | null, days: number) => {
    const item = carry(todo({ repeat }), days);
    return occurrenceDate(item, item.dueDate!);
  };
  assert.equal(of(null, 5), FRIDAY);
  assert.equal(of('daily', 2), '2027-01-17');
  assert.equal(of('weekdays', 2), FRIDAY);
  assert.equal(of('weekdays', 4), '2027-01-19');
  assert.equal(of('weekly', 6), FRIDAY);
  assert.equal(of('weekly', 8), '2027-01-22');
  assert.equal(of('monthly', 5), FRIDAY);
});

const step = (id: string, done: boolean, text = id): ChecklistItem => ({
  id,
  text,
  done,
});
function merge(base: TesseraItem, a: TesseraItem, b: TesseraItem) {
  const [one, two] = [
    mergeItems3Way([base], [a], [b]),
    mergeItems3Way([base], [b], [a]),
  ];
  assert.deepEqual(one.items, two.items);
  assert.equal(one.conflicts.length, 0);
  return one.items[0]!;
}
const complete = (item: TesseraItem, updatedAt: number, today = FRIDAY) => ({
  ...item,
  ...completeRepeating(item, today),
  updatedAt,
});

for (const repeat of REPEATS)
  for (const [phoneAt, name] of [
    [50, 'before'],
    [200, 'after'],
  ] as const)
    test(`${repeat}: subtasks changed on a phone ${name} the desktop completed the todo`, () => {
      const base = todo({
        repeat,
        items: [step('s1', true), step('s2', false), step('s3', false)],
      });
      const phone = {
        ...base,
        items: [
          step('s1', true),
          step('s2', true),
          step('s3', false, 'renamed'),
          step('new', true),
        ],
        updatedAt: phoneAt,
      };
      const merged = merge(base, complete(base, 100), phone);
      assert.equal(merged.dueDate, nextRepeatDate(base, FRIDAY));
      assert.deepEqual(merged.items, [
        step('s1', false),
        step('s2', false),
        step('s3', false, 'renamed'),
        step('new', false),
      ]);
      assert.ok(merged.updatedAt > 50);
      if (phoneAt === 200) assert.ok(merged.updatedAt > 200);
    });

test('the phone carried the todo forward and ticked a subtask', () => {
  const base = todo({ repeat: 'weekly', items: [step('s1', false)] });
  const phone = {
    ...carry(base, 1),
    items: [step('s1', true)],
    updatedAt: 200,
  };
  const merged = merge(base, complete(base, 100), phone);
  assert.equal(merged.dueDate, '2027-01-22');
  assert.equal(merged.carriedFromDate, null);
  assert.deepEqual(merged.items, [step('s1', false)]);
});

test('a subtask ticked for the next date stays ticked', () => {
  const base = todo({
    repeat: 'weekly',
    items: [step('s1', false), step('s2', false)],
  });
  const desktop = {
    ...complete(base, 100),
    items: [step('s1', true), step('s2', false)],
  };
  const phone = {
    ...base,
    items: [step('s1', false), step('s2', true)],
    updatedAt: 200,
  };
  assert.deepEqual(merge(base, desktop, phone).items, desktop.items);
});

test('a subtask deleted by the device that completed the todo stays deleted', () => {
  const base = todo({ repeat: 'weekly', items: [step('s1', false)] });
  const desktop = { ...complete(base, 100), items: [] };
  const phone = { ...base, items: [step('s1', true)], updatedAt: 200 };
  assert.deepEqual(merge(base, desktop, phone).items, []);
});

test('two devices completed different numbers of dates: the later one counts', () => {
  const base = todo({ repeat: 'daily', items: [step('s1', false)] });
  const desktop = complete(complete(base, 100), 110);
  const phone = {
    ...complete(base, 200),
    items: [step('s1', true)],
  };
  const merged = merge(base, desktop, phone);
  assert.equal(merged.dueDate, '2027-01-17');
  assert.deepEqual(merged.items, [step('s1', false)]);
});

test('moving a weekly todo by hand keeps the ticks of both devices', () => {
  const base = todo({
    repeat: 'weekly',
    items: [step('s1', false), step('s2', false)],
  });
  const desktop = {
    ...base,
    dueDate: '2027-01-18',
    items: [step('s1', true), step('s2', false)],
    updatedAt: 100,
  };
  const phone = {
    ...base,
    items: [step('s1', false), step('s2', true)],
    updatedAt: 200,
  };
  const merged = merge(base, desktop, phone);
  assert.equal(merged.dueDate, '2027-01-18');
  assert.deepEqual(
    merged.items!.map(s => s.done),
    [true, true]
  );
});

test('carried over a whole day, a ringing todo is quiet until today, and that is not an edit', () => {
  const base = todo({ dueTime: '22:00', alertBeforeMin: 10, alertEveryMin: 5 });
  const today = shiftLocalIsoDate(FRIDAY, 3);
  const opened = rollOverOverdueItems([base], today, 100).items[0]!;
  assert.equal(opened.snoozedUntil, new Date(`${today}T21:50`).getTime());
  // Opened every morning, or without a repeated ring: no snooze.
  assert.equal(carry(base, 3).snoozedUntil, undefined);
  const once = todo({ dueTime: '22:00', alertBeforeMin: 10 });
  assert.equal(
    rollOverOverdueItems([once], today, 100).items[0]!.snoozedUntil,
    undefined
  );
  // The other device completed or moved it before: that wins, also after one more carry.
  const nextDay = rollOverOverdueItems(
    [opened],
    shiftLocalIsoDate(today, 1),
    9
  );
  for (const carried of [opened, nextDay.items[0]!]) {
    for (const over of [
      { status: 'done' },
      { dueDate: '2027-02-01' },
    ] as const) {
      const other = { ...base, ...over, updatedAt: 50 };
      const merged = mergeItems3Way([base], [carried], [other], 'auto');
      assert.equal(merged.items.length, 1);
      assert.equal(merged.items[0]!.dueDate, other.dueDate);
      assert.equal(merged.items[0]!.status, other.status);
      if (other.status !== 'done')
        assert.equal(merged.items[0]!.snoozedUntil ?? null, null);
    }
  }
});
