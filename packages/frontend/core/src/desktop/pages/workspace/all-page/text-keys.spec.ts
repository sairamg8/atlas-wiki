import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from 'vitest';

const src = join(__dirname, '../../../../');
const texts: Record<string, string> = JSON.parse(
  readFileSync(join(src, '../../i18n/src/resources/en.json'), 'utf8')
);

test('every button text of the app has an entry, so no raw key is shown', () => {
  const missing = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file) && !file.includes('.spec.'))
    .flatMap(file =>
      // Keys that start with a capital are the English text themselves.
      [
        ...readFileSync(join(src, file), 'utf8').matchAll(
          /\bt\['([a-z][^']*)'\]/g
        ),
      ]
        .map(match => match[1])
        // "Tasks properties": here the word itself is meant.
        .filter(key => key !== 'properties')
        .filter(key => !(key in texts) && !(`${key}_other` in texts))
        .map(key => `${file}: ${key}`)
    );
  expect(missing).toEqual([]);
});
