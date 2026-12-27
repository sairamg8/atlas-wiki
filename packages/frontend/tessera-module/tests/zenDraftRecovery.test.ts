import assert from 'node:assert/strict';
import test from 'node:test';
import type { TesseraItem } from '@tessera/core';
import { runDraftRecovery } from '../src/components/runDraftRecovery.ts';
import { normalizeSavedDraft } from '../src/hooks/zenDraftNormalize.ts';
import { packDraftBase, unpackDraft } from '../src/services/zenDraftBase.ts';
import {
  clearZenDraftJournal,
  loadZenDraftJournal,
  saveZenDraftJournal,
} from '../src/services/zenDraftJournal.ts';

test('successful deleted-task recovery clears the retained editor draft', () => {
  const draft = { id: 'deleted-task', title: 'Preserved draft' };
  const recovered = { id: 'new-task', title: 'Preserved draft' };
  let cleared = false;

  const result = runDraftRecovery(
    draft,
    candidate => {
      assert.equal(candidate, draft);
      return recovered;
    },
    () => {
      cleared = true;
    }
  );

  assert.equal(result, recovered);
  assert.equal(cleared, true);
});

test('failed deleted-task recovery keeps the retained editor draft', () => {
  const draft = { id: 'deleted-task', title: 'Preserved draft' };
  let cleared = false;

  const result = runDraftRecovery(
    draft,
    () => null,
    () => {
      cleared = true;
    }
  );

  assert.equal(result, null);
  assert.equal(cleared, false);
  assert.equal(draft.title, 'Preserved draft');
});

test('zenDraftJournal stores multiple drafts independently and clears only the requested id', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
  saveZenDraftJournal(
    {
      itemId: 'a',
      isNew: true,
      draft: { id: 'a', title: 'Draft A' } as never,
      tagInput: '',
      updatedAt: 10,
    },
    mockStorage
  );
  saveZenDraftJournal(
    {
      itemId: 'b',
      isNew: false,
      draft: { id: 'b', title: 'Draft B' } as never,
      tagInput: 't',
      updatedAt: 20,
    },
    mockStorage
  );
  assert.equal(loadZenDraftJournal(mockStorage, 'a')?.draft.title, 'Draft A');
  assert.equal(loadZenDraftJournal(mockStorage, 'b')?.draft.title, 'Draft B');
  clearZenDraftJournal('a', mockStorage);
  assert.equal(loadZenDraftJournal(mockStorage, 'a'), null);
  assert.equal(loadZenDraftJournal(mockStorage, 'b')?.draft.title, 'Draft B');
});

/** localStorage with room for `quota` characters. */
function smallStorage(quota: number) {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > quota) throw new Error('QuotaExceededError');
      store.set(k, v);
    },
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
}
const photo = (id: string) => ({
  id,
  name: id,
  size: 1,
  type: 'image/png',
  dataUrl: `data:${id}${'x'.repeat(5000)}`,
});
const item = (over: object) =>
  ({
    id: 'a',
    title: 'Trip',
    body: '',
    tags: ['t'],
    items: [],
    attachments: [photo('p1')],
    updatedAt: 1,
    ...over,
  }) as unknown as TesseraItem;
const entryOf = (draft: TesseraItem, base: TesseraItem) => ({
  itemId: draft.id,
  isNew: false,
  draft,
  base: packDraftBase(draft, base),
  tagInput: '',
  updatedAt: 10,
});

test('the base in the journal does not store photos a second time', () => {
  const base = item({ attachments: [photo('p1'), photo('p2')] });
  const draft = item({ title: 'Trip 2' });
  const packed = packDraftBase(draft, base);
  assert.deepEqual(packed, { title: 'Trip', attachments: ['p1', 'p2'] });

  const back = unpackDraft(entryOf(draft, base), base);
  assert.equal(back.base.title, 'Trip');
  assert.deepEqual(
    back.base.attachments!.map(a => a.dataUrl),
    base.attachments!.map(a => a.dataUrl)
  );
});

test('a full storage keeps the draft text, photos come back from the todo', () => {
  const storage = smallStorage(3000);
  const base = item({});
  saveZenDraftJournal(entryOf(item({ body: 'long text' }), base), storage);
  const entry = loadZenDraftJournal(storage, 'a')!;
  assert.equal(entry.draft.body, 'long text');
  const { draft } = unpackDraft(entry, base);
  assert.equal(draft.attachments![0]!.dataUrl, base.attachments![0]!.dataUrl);
});

test('an old journal entry without a base loses no entry of either side', () => {
  const sub = (id: string) => ({ id, text: id, done: false });
  const draft = item({ tags: ['t', 'pc'], items: [sub('one'), sub('pc')] });
  const latest = item({
    tags: ['t', 'phone'],
    items: [sub('one'), sub('phone')],
    attachments: [photo('p1'), photo('phone')],
  });
  const back = unpackDraft({ draft }, latest);
  const saved = normalizeSavedDraft(
    back.draft,
    latest,
    false,
    back.base,
    20,
    '2027-01-15'
  );
  assert.deepEqual(saved.items!.map(s => s.id).sort(), ['one', 'pc', 'phone']);
  assert.deepEqual([...saved.tags].sort(), ['pc', 'phone', 't']);
  assert.deepEqual(saved.attachments!.map(a => a.id).sort(), ['p1', 'phone']);
});
