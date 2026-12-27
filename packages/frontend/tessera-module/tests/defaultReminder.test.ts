import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dueTimestamp,
  withDefaultReminder,
} from '../src/services/defaultReminder.ts';

const NOW = new Date(2027, 0, 15, 9, 0).getTime();
const at = (dueTime: string, dueDate = '2027-01-15') => ({
  dueDate,
  dueTime,
  alertBeforeMin: null as number | null,
});

test('dueTimestamp parses local date + time and rejects bad input', () => {
  assert.equal(
    dueTimestamp(at('09:30')),
    new Date(2027, 0, 15, 9, 30).getTime()
  );
  assert.equal(dueTimestamp(at('24:00')), null);
  assert.equal(dueTimestamp({ dueDate: '2027-01-15', dueTime: null }), null);
  assert.equal(dueTimestamp({ dueDate: null, dueTime: '09:00' }), null);
});

test('future todo gets the default 10 minute reminder', () => {
  assert.equal(
    withDefaultReminder(at('10:00'), NOW, undefined).alertBeforeMin,
    10
  );
  assert.equal(
    withDefaultReminder(at('08:00', '2027-01-16'), NOW, undefined)
      .alertBeforeMin,
    10
  );
});

test('custom lead time is used; 0 or null turns it off', () => {
  assert.equal(withDefaultReminder(at('10:00'), NOW, 5).alertBeforeMin, 5);
  assert.equal(withDefaultReminder(at('10:00'), NOW, 0).alertBeforeMin, null);
  assert.equal(
    withDefaultReminder(at('10:00'), NOW, null).alertBeforeMin,
    null
  );
});

test('due soon: remind at due time; due now or past: no reminder', () => {
  assert.equal(
    withDefaultReminder(at('09:01'), NOW + 50_000, 10).alertBeforeMin,
    0
  );
  assert.equal(withDefaultReminder(at('09:10'), NOW, 10).alertBeforeMin, 0);
  assert.equal(withDefaultReminder(at('09:05'), NOW, 10).alertBeforeMin, 0);
  assert.equal(withDefaultReminder(at('09:00'), NOW, 10).alertBeforeMin, null);
  assert.equal(withDefaultReminder(at('08:00'), NOW, 10).alertBeforeMin, null);
});

test('an existing reminder is kept', () => {
  assert.equal(
    withDefaultReminder({ ...at('10:00'), alertBeforeMin: 30 }, NOW, 10)
      .alertBeforeMin,
    30
  );
});
