import { expect, test } from 'vitest';

import { rankLinkDocs } from './rank-link-docs';

const candidates = {
  currentDocId: 'open',
  docs: ['open', 'other', 'within', 'journal', 'recent', 'trash', 'new'].map(
    id => ({
      id,
      title: id === 'new' ? 'Plan for today' : id,
      tags: [],
      createDate: 0,
      trash: id === 'trash',
    })
  ),
  nearby: new Set(['open', 'within', 'journal', 'new']),
  recent: ['open', 'journal', 'recent', 'trash'],
  isElsewhere: (id: string) => id === 'journal',
};

test('empty link query lists folder peers, recents, then remaining workspace docs', () => {
  const docs = rankLinkDocs({ ...candidates, query: '' }, []);
  expect(docs.map(doc => doc.id)).toEqual(['within', 'new', 'recent', 'other']);
});

test('search keeps unindexed titles and drops duplicate, missing, deleted and journal hits', () => {
  const hits = [
    'other',
    'foreign',
    'open',
    'journal',
    'trash',
    'within',
    'other',
  ].map(id => ({ id }));
  const docs = rankLinkDocs({ ...candidates, query: 'PLAN' }, hits);
  expect(docs.map(doc => doc.id)).toEqual(['within', 'new', 'other']);
});

test('unfiled docs still have workspace results before indexing finishes', () => {
  const docs = rankLinkDocs(
    { ...candidates, query: 'with', nearby: new Set() },
    []
  );
  expect(docs.map(doc => doc.id)).toEqual(['within']);
});
