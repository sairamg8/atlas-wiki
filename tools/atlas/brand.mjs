// Puts the product name of brand.json where people can read it: translations and
// the texts in the code. Runs once per AFFiNE update too, so a text that AFFiNE
// adds never brings the old name back. `--check` only reports what is left.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { codeDirs, localeDir, renameCode, showsName } from './brand-code.mjs';
import {
  displayName,
  normalizeLocale,
  previousNames,
} from './normalize-locale.mjs';

const check = process.argv.includes('--check');
const left = [];
function rename(path, change) {
  const before = readFileSync(path, 'utf8');
  const after = change(before);
  if (after === before) return;
  if (check) left.push(path);
  else writeFileSync(path, after);
}

for (const file of readdirSync(localeDir).filter(f => f.endsWith('.json')))
  rename(join(localeDir, file), normalizeLocale);

const files = execFileSync(
  'git',
  ['grep', '-lIzE', previousNames.join('|'), '--', ...codeDirs],
  { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
).split('\0');
for (const path of files.filter(showsName)) rename(path, renameCode);

if (left.length)
  throw new Error(
    `Another product name than ${displayName} is left in:\n` + left.join('\n')
  );
