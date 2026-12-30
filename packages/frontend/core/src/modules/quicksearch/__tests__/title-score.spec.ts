import { expect, test } from 'vitest';

import { titleScore } from '../utils/title-score';

test('the doc with the typed title comes first, then titles that start so', () => {
  const docs = [
    { title: 'Trip', score: 9 }, // has the word in its text
    { title: 'One more', score: 3 },
    { title: 'One', score: 2 },
    { title: 'No one', score: 4 },
  ];
  const sorted = docs
    .map(doc => ({ ...doc, score: doc.score + titleScore(doc.title, ' one ') }))
    .sort((a, b) => b.score - a.score);
  expect(sorted.map(doc => doc.title)).toEqual([
    'One',
    'One more',
    'Trip',
    'No one',
  ]);
});

test('nothing typed, or a title that is made by the app, changes nothing', () => {
  expect(titleScore('One', ' ')).toBe(0);
  expect(titleScore({ i18nKey: 'Untitled' }, 'one')).toBe(0);
});
