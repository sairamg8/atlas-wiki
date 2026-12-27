import test from 'node:test';
import assert from 'node:assert/strict';
import type { TesseraItem } from '@tessera/core';
import {
  reminderWhenLabel,
  upcomingTaskReminders,
} from '../src/services/taskReminders.ts';

const NOW = new Date(2027, 0, 15, 9, 0).getTime();

function item(over: Partial<TesseraItem>): TesseraItem {
  return {
    id: 'a',
    key: 'TES-1',
    title: 'Write report',
    status: 'todo',
    dueDate: '2027-01-15',
    dueTime: '10:00',
    alertBeforeMin: 10,
    ...over,
  } as TesseraItem;
}

test('a future reminder fires lead minutes before the due time', () => {
  const [r] = upcomingTaskReminders([item({})], NOW);
  assert.equal(r.atMs, new Date(2027, 0, 15, 9, 50).getTime());
  assert.equal(r.title, 'Write report');
  assert.equal(r.body, 'Due in 10 min (10:00)');
});

test('the id changes when the schedule changes, so a moved todo re-arms', () => {
  const [a] = upcomingTaskReminders([item({})], NOW);
  const [b] = upcomingTaskReminders([item({ dueTime: '11:00' })], NOW);
  assert.notEqual(a.id, b.id);
});

test('done, deleted, unscheduled and past reminders are left out', () => {
  const list = upcomingTaskReminders(
    [
      item({ id: 'done', status: 'done' }),
      item({ id: 'gone', deletedAt: NOW }),
      item({ id: 'none', alertBeforeMin: null }),
      item({ id: 'notime', dueTime: null }),
      item({ id: 'past', dueTime: '09:05' }),
    ],
    NOW
  );
  assert.deepEqual(list, []);
});

test('sorted soonest first; 0 minutes means at the due time', () => {
  const list = upcomingTaskReminders(
    [
      item({ id: 'late', dueTime: '18:00' }),
      item({ id: 'soon', dueTime: '09:30', alertBeforeMin: 0 }),
    ],
    NOW
  );
  assert.deepEqual(
    list.map(r => r.id.split('|')[0]),
    ['soon', 'late']
  );
  assert.equal(list[0].body, 'Due now');
  assert.equal(reminderWhenLabel(0, '09:30'), 'Due now');
});

test('a blank title still gets a readable notification', () => {
  const [r] = upcomingTaskReminders([item({ title: '  ' })], NOW);
  assert.equal(r.title, 'Todo reminder');
});

test('the desktop app and the phone also get the reminders of the last day', () => {
  const g = globalThis as Record<string, unknown>;
  const items = [
    item({ id: 'missed', dueTime: '09:05' }),
    item({ id: 'done', dueTime: '09:05', status: 'done' }),
    item({ id: 'old', dueDate: '2027-01-14', dueTime: '09:05' }),
    item({ id: 'next' }),
  ];
  const ids = () =>
    upcomingTaskReminders(items, NOW).map(r => r.id.split('|')[0]);
  const electron = { tesseraFocus: { syncTaskReminders: async () => 0 } };
  try {
    g.window = { __apis: electron };
    assert.deepEqual(ids(), ['missed', 'next']);
    g.window = { TesseraAndroid: { syncTaskReminders: () => 0 } };
    assert.deepEqual(ids(), ['missed', 'next']);
  } finally {
    delete g.window;
  }
  assert.deepEqual(ids(), ['next']);
});
