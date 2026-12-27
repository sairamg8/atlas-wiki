import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  groupTodosByDate,
  todoDayKey,
} from '../src/services/todoDateGroups.ts';

type Item = Parameters<typeof groupTodosByDate>[0][number];

let seq = 0;
function todo(p: Partial<Item>): Item {
  seq += 1;
  return {
    id: `t${seq}`,
    key: `T-${seq}`,
    workspaceId: 'ws',
    clusterId: null,
    type: 'task',
    title: `todo ${seq}`,
    body: '',
    tags: [],
    vitality: 'spark',
    status: 'todo',
    priority: 'medium',
    estimatedMin: 25,
    loggedMin: 0,
    accent: 'amber',
    x: 0,
    y: 0,
    createdAt: new Date(2027, 0, 15, 9).getTime(),
    updatedAt: 0,
    ...p,
  } as Item;
}

const TODAY = '2027-01-15';

test('addDays crosses month and year boundaries', () => {
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test('todoDayKey uses dueDate, else the creation day; bad dates fall back', () => {
  assert.equal(
    todoDayKey({ dueDate: '2027-01-03', createdAt: 0 }),
    '2027-01-03'
  );
  const created = new Date(2027, 0, 9, 23, 30).getTime();
  assert.equal(todoDayKey({ dueDate: null, createdAt: created }), '2027-01-09');
  assert.equal(
    todoDayKey({ dueDate: '2027-02-30', createdAt: created }),
    '2027-01-09'
  );
  assert.equal(
    todoDayKey({ dueDate: 'garbage', createdAt: created }),
    '2027-01-09'
  );
});

test('today always exists and comes first, even with no todos', () => {
  const groups = groupTodosByDate([], TODAY);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, 'd:2027-01-15');
  assert.equal(groups[0].label, 'Today');
  assert.equal(groups[0].openCount, 0);
});

test('current month by day, earlier months by month, future by day', () => {
  const groups = groupTodosByDate(
    [
      todo({ dueDate: '2027-01-15' }),
      todo({ dueDate: '2027-01-16' }),
      todo({ dueDate: '2027-03-01' }),
      todo({ dueDate: '2027-01-14' }),
      todo({ dueDate: '2027-01-02' }),
      todo({ dueDate: '2026-12-31' }),
      todo({ dueDate: '2026-12-01' }),
      todo({ dueDate: '2026-10-05' }),
    ],
    TODAY
  );
  assert.deepEqual(
    groups.map(g => g.key),
    [
      'd:2027-01-15',
      'd:2027-01-16',
      'd:2027-03-01',
      'd:2027-01-14',
      'd:2027-01-02',
      'm:2026-12',
      'm:2026-10',
    ]
  );
  assert.equal(groups[1].label, 'Tomorrow');
  assert.equal(groups[3].label, 'Yesterday');
  const dec = groups.find(g => g.key === 'm:2026-12');
  assert.equal(dec?.items.length, 2);
  // November has no todos, so no November group.
  assert.equal(
    groups.some(g => g.key === 'm:2026-11'),
    false
  );
});

test('on the 1st, last month is already one month group', () => {
  const groups = groupTodosByDate(
    [todo({ dueDate: '2027-01-31' }), todo({ dueDate: '2027-01-01' })],
    '2027-02-01'
  );
  assert.deepEqual(
    groups.map(g => g.key),
    ['d:2027-02-01', 'm:2027-01']
  );
  assert.equal(groups[1].items.length, 2);
});

test('open first, by time then creation; done last; counts open', () => {
  const groups = groupTodosByDate(
    [
      todo({ id: 'done', dueDate: TODAY, status: 'done', dueTime: '08:00' }),
      todo({ id: 'late', dueDate: TODAY, dueTime: '17:00' }),
      todo({ id: 'early', dueDate: TODAY, dueTime: '09:30' }),
      todo({ id: 'untimed-old', dueDate: TODAY, createdAt: 1 }),
      todo({ id: 'untimed-new', dueDate: TODAY, createdAt: 2 }),
    ],
    TODAY
  );
  assert.deepEqual(
    groups[0].items.map(i => i.id),
    ['early', 'late', 'untimed-old', 'untimed-new', 'done']
  );
  assert.equal(groups[0].openCount, 4);
});

test('deleted todos are left out', () => {
  const groups = groupTodosByDate(
    [todo({ dueDate: TODAY, deletedAt: 5 })],
    TODAY
  );
  assert.equal(groups[0].items.length, 0);
});

test('a future date in another year shows the year', () => {
  const groups = groupTodosByDate([todo({ dueDate: '2028-01-15' })], TODAY);
  assert.match(groups[1].label, /2028/);
});
