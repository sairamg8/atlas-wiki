import { LiveData } from '@toeverything/infra';
import { expect, test } from 'vitest';

import { setup } from './setup';

test('the journal panel hears of a doc that goes to Trash or gets a new date', async () => {
  const { docs } = setup();
  const kept = docs.createDoc({ title: 'Kept' });
  const other = docs.createDoc({ title: 'Other' });
  const dates = new Map<string, number | undefined>();
  LiveData.from(docs.allDocDates$(), []).subscribe(list => {
    dates.clear();
    list.forEach(doc => dates.set(doc.id, doc.updatedDate));
  });

  other.setMeta({ updatedDate: 5 });
  expect(dates.get(other.id)).toBe(5);
  expect(dates.has(kept.id)).toBe(true);

  await other.moveToTrash();
  expect([...dates.keys()]).toEqual([kept.id]);
});
