import { readFileSync } from 'node:fs';

export const { displayName, previousNames } = JSON.parse(
  readFileSync(new URL('./brand.json', import.meta.url), 'utf8')
);
if (!displayName || previousNames.includes(displayName))
  throw new Error('Invalid brand configuration');
// Only the name as a word of its own: AFFiNETheme is code, toeverything/AFFiNE an address.
const oldName = new RegExp(
  `(?<![\\w/.@-])(${previousNames.join('|')})(?![\\w/@]|-\\$|\\.git)`,
  'g'
);
export const renameText = text => text.replace(oldName, displayName);
// Keep translation keys, identifiers, storage paths and URL schemes stable.
// The locale files are flat string dictionaries. Preserve their formatting.
export function normalizeLocale(before) {
  const dict = JSON.parse(before);
  const after = before.replace(
    /(:\s*)("(?:[^"\\]|\\.)*")/g,
    (whole, prefix, raw) => {
      const value = JSON.parse(raw);
      const renamed = previousNames.reduce(
        (v, name) => v.replaceAll(name, displayName),
        value
      );
      return value === renamed ? whole : prefix + JSON.stringify(renamed);
    }
  );
  if (before === after) return before;
  const result = JSON.parse(after);
  if (Object.keys(dict).some(k => !(k in result)))
    throw new Error('Translation keys changed');
  return after;
}
