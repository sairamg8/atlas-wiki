import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalItemContent,
  completeRepeating,
  createActiveFocus,
  mergeItems3Way,
  nextRepeatDate,
  rollOverOverdueItems,
  sanitizeSnapshot,
  type TesseraItem,
} from '../src/index.ts';

// 2027-01-15 is a Friday.
const FRIDAY = '2027-01-15';

function todo(over: Partial<TesseraItem> = {}): TesseraItem {
  return {
    id: 'a',
    key: 'TES-1',
    workspaceId: 'w',
    clusterId: null,
    type: 'note',
    title: 'Take medicine',
    body: '',
    tags: [],
    vitality: 'spark',
    status: 'todo',
    priority: 'medium',
    estimatedMin: 25,
    loggedMin: 0,
    dueDate: FRIDAY,
    dueTime: '09:00',
    alertBeforeMin: 0,
    accent: 'amber',
    x: 0,
    y: 0,
    createdAt: 1,
    updatedAt: 1,
    ...over,
  };
}
const next = (over: Partial<TesseraItem>, after = FRIDAY) =>
  nextRepeatDate(todo(over), after);

test('each repeat rule gives the next date of its series', () => {
  assert.equal(next({ repeat: 'daily' }), '2027-01-16');
  assert.equal(next({ repeat: 'weekdays' }), '2027-01-18');
  assert.equal(next({ repeat: 'weekly' }), '2027-01-22');
  assert.equal(next({ repeat: 'monthly' }), '2027-02-15');
  assert.equal(next({}), null);
  assert.equal(next({ repeat: 'daily', dueDate: null }), null);
});

test('dates cross month, year and leap-day borders', () => {
  assert.equal(next({ repeat: 'daily' }, '2027-12-31'), '2028-01-01');
  assert.equal(next({ repeat: 'daily' }, '2028-02-28'), '2028-02-29');
  assert.equal(
    next({ repeat: 'monthly', dueDate: '2027-12-15' }, '2027-12-15'),
    '2028-01-15'
  );
});

test('a monthly todo of the 31st comes back to the 31st after short months', () => {
  let item = todo({ repeat: 'monthly', dueDate: '2027-01-31' });
  const dates: string[] = [];
  for (let i = 0; i < 4; i++) {
    item = { ...item, ...completeRepeating(item, item.dueDate!) };
    dates.push(item.dueDate!);
  }
  assert.deepEqual(dates, [
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
    '2027-05-31',
  ]);
});

test('choosing another date starts the monthly series over from it', () => {
  const moved = todo({
    repeat: 'monthly',
    repeatDay: 31,
    dueDate: '2027-02-10',
  });
  assert.equal(completeRepeating(moved, '2027-02-10')?.dueDate, '2027-03-10');
});

test('completing opens the todo again on its next date with fresh subtasks', () => {
  const patch = completeRepeating(
    todo({
      repeat: 'daily',
      status: 'inprogress',
      items: [{ id: 's', text: 'With water', done: true }],
    }),
    FRIDAY
  );
  assert.deepEqual(patch, {
    status: 'todo',
    dueDate: '2027-01-16',
    carriedFromDate: null,
    repeatDay: null,
    items: [{ id: 's', text: 'With water', done: false }],
  });
  assert.equal(completeRepeating(todo(), FRIDAY), null);
});

test('done early skips the date it was done for', () => {
  const item = todo({ repeat: 'weekly' });
  assert.equal(completeRepeating(item, '2027-01-13')?.dueDate, '2027-01-22');
});

test('completed from an alert just after midnight: the new day is not skipped', () => {
  const late = todo({ repeat: 'daily', dueTime: '23:50' });
  const day = (item: TesseraItem, today: string) =>
    completeRepeating(item, today, FRIDAY)?.dueDate;
  assert.equal(day(late, '2027-01-16'), '2027-01-16');
  const carried = {
    ...late,
    dueDate: '2027-01-16',
    carriedFromDate: FRIDAY,
  };
  assert.equal(day(carried, '2027-01-16'), '2027-01-16');
  // An alert left unanswered for days never moves the todo into the past.
  assert.equal(day(late, '2027-01-20'), '2027-01-20');
  // The app was closed for days: the alert is newer than the stored date.
  const stale = { ...late, dueDate: '2027-01-10' };
  assert.equal(day(stale, FRIDAY), '2027-01-16');
});

test('a carried todo keeps the weekday the user chose', () => {
  const [carried] = rollOverOverdueItems(
    [todo({ repeat: 'weekly' })],
    '2027-01-19',
    5
  ).items;
  assert.equal(carried!.dueDate, '2027-01-19');
  assert.equal(
    completeRepeating(carried!, '2027-01-19')?.dueDate,
    '2027-01-22'
  );
});

test('completed on one device while another carries it forward: completed wins', () => {
  const base = todo({ repeat: 'weekly' });
  const done = { ...base, ...completeRepeating(base, FRIDAY), updatedAt: 10 };
  const [carried] = rollOverOverdueItems([base], '2027-01-16', 20).items;
  for (const [local, remote] of [
    [done, carried!],
    [carried!, done],
  ]) {
    const { items, conflicts } = mergeItems3Way([base], [local!], [remote!]);
    assert.equal(items[0]!.dueDate, '2027-01-22');
    assert.equal(items[0]!.carriedFromDate, null);
    assert.equal(conflicts.length, 0);
  }
});

test('both devices complete the same day: the todo moves on once', () => {
  const base = todo({ repeat: 'daily' });
  const phone = { ...base, ...completeRepeating(base, FRIDAY), updatedAt: 10 };
  const laptop = { ...base, ...completeRepeating(base, FRIDAY), updatedAt: 20 };
  const { items } = mergeItems3Way([base], [phone], [laptop]);
  assert.equal(items.length, 1);
  assert.equal(items[0]!.dueDate, '2027-01-16');
});

test('repeat and alert settings of two devices both survive a merge', () => {
  const base = todo();
  const { items } = mergeItems3Way(
    [base],
    [{ ...base, repeat: 'daily', updatedAt: 10 }],
    [{ ...base, alertEveryMin: 5, updatedAt: 20 }]
  );
  assert.equal(items[0]!.repeat, 'daily');
  assert.equal(items[0]!.alertEveryMin, 5);
});

test('a changed repeat, alert or snooze counts as a change to sync', () => {
  const plain = canonicalItemContent(todo());
  for (const over of [
    { repeat: 'daily' },
    { repeatDay: 31 },
    { alertEveryMin: 5 },
    { snoozedUntil: 99 },
  ] as Partial<TesseraItem>[])
    assert.notEqual(canonicalItemContent(todo(over)), plain);
});

test('stored settings are kept, damaged ones are dropped', () => {
  const read = (over: object) =>
    sanitizeSnapshot({ items: [{ ...todo(), ...over }] }).items[0]!;
  const good = {
    repeat: 'monthly',
    repeatDay: 31,
    alertEveryMin: 5,
    snoozedUntil: 1_800_000_000_000,
  };
  const kept = read(good);
  for (const [key, value] of Object.entries(good))
    assert.equal(kept[key as keyof TesseraItem], value);
  const damaged = read({
    repeat: 'hourly',
    repeatDay: 40,
    alertEveryMin: -5,
    snoozedUntil: 'soon',
  });
  for (const key of Object.keys(good))
    assert.equal(damaged[key as keyof TesseraItem], null);
});

test('a repeating todo starts every focus with its full estimate', () => {
  const logged = { estimatedMin: 25, loggedMin: 25 };
  assert.equal(createActiveFocus(todo(logged)).plannedSec, 60);
  assert.equal(
    createActiveFocus(todo({ ...logged, repeat: 'daily' })).plannedSec,
    25 * 60
  );
});

test('completing on one device alone is not a change from Drive', () => {
  const base = todo({
    repeat: 'daily',
    items: [{ id: 's', text: 'Shop', done: true }],
  });
  const done = { ...base, ...completeRepeating(base, FRIDAY), updatedAt: 2 };
  const { items, stats } = mergeItems3Way([base], [done], [base], 'auto');
  assert.deepEqual(items, [done]);
  assert.deepEqual(stats, {
    cloudToLocal: 0,
    localToCloud: 1,
    autoResolved: 0,
  });
});
