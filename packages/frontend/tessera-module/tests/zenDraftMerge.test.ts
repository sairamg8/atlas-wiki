import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSnapshot, type TesseraItem } from '@tessera/core';
import { normalizeSavedDraft } from '../src/hooks/zenDraftNormalize.ts';

const sub = (id: string, done = false) => ({ id, text: id, done });
const file = (id: string) => ({ id, name: id });
const base = {
  ...createInitialSnapshot(1_700_000_000_000).items[0]!,
  items: [sub('s1'), sub('s2')],
  attachments: [file('f1')],
  tags: ['x', 'old'],
} as unknown as TesseraItem;
const change = (over: object) => ({ ...base, ...over }) as TesseraItem;
const save = (draft: TesseraItem, latest: TesseraItem) =>
  normalizeSavedDraft(draft, latest, false, base, 5, '2026-12-23');
const ids = (list: { id: string }[] | undefined) =>
  (list ?? []).map(entry => entry.id).sort();

test('saving an open editor keeps what synced in meanwhile', () => {
  const saved = save(
    change({
      items: [sub('s1', true), sub('s2')],
      attachments: [file('f1'), file('laptop')],
      tags: ['x', 'old', 'laptop'],
    }),
    change({
      items: [sub('s1'), sub('s2'), sub('phone')],
      attachments: [file('f1'), file('phone')],
      tags: ['x', 'old', 'phone'],
    })
  );
  assert.deepEqual(ids(saved.items), ['phone', 's1', 's2']);
  assert.equal(saved.items!.find(it => it.id === 's1')!.done, true);
  assert.deepEqual(ids(saved.attachments), ['f1', 'laptop', 'phone']);
  assert.deepEqual([...saved.tags].sort(), ['laptop', 'old', 'phone', 'x']);
});

test('entries removed on either side stay removed', () => {
  const saved = save(
    change({ items: [sub('s1')], tags: ['x'] }),
    change({ items: [sub('s2')], tags: ['x', 'old', 'phone'] })
  );
  assert.deepEqual(ids(saved.items), []);
  assert.deepEqual([...saved.tags].sort(), ['phone', 'x']);
});

test('a list the editor did not touch comes from the latest copy', () => {
  const latest = change({ items: [sub('phone')], tags: [] });
  const saved = save(change({ title: 'New title' }), latest);
  assert.equal(saved.title, 'New title');
  assert.deepEqual(saved.items, latest.items);
  assert.deepEqual(saved.tags, []);
});

test('a tick from before the todo was completed elsewhere does not land on its next date', () => {
  const daily = change({
    repeat: 'daily',
    status: 'todo',
    dueDate: '2026-12-23',
    carriedFromDate: null,
  });
  const saved = normalizeSavedDraft(
    { ...daily, items: [sub('s1', true), sub('s2'), sub('added')] },
    { ...daily, dueDate: '2026-12-24', updatedAt: daily.updatedAt + 1 },
    false,
    daily,
    5,
    '2026-12-23'
  );
  assert.equal(saved.dueDate, '2026-12-24');
  assert.deepEqual(ids(saved.items), ['added', 's1', 's2']);
  assert.ok(saved.items!.every(step => !step.done));
});
