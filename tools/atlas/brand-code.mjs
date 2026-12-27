// Which code files show the product name, and how it is renamed in them.
// Used by brand.mjs and, for merge conflicts, by resolve-overlays.mjs.
import { readFileSync } from 'node:fs';

import { renameText } from './normalize-locale.mjs';

// In these files the old name means the other project, whose releases, files or
// license they name.
const keep = new Set(
  readFileSync(new URL('./brand-keep.txt', import.meta.url), 'utf8')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
);

export const codeDirs = ['packages', 'blocksuite/affine', 'tools/cli'];
export const localeDir = 'packages/frontend/i18n/src/resources';

/** Names in tests, licenses and Rust are not on screen. */
export const showsName = path =>
  codeDirs.some(dir => path.startsWith(dir + '/')) &&
  /\.(tsx?|m?js|json|html|xml|ejs|java|kt)$/.test(path) &&
  !path.startsWith(localeDir + '/') &&
  !/(\.spec\.|\.stories\.|\.gen\.|\/(__tests__|tests?|androidTest|fixtures|track)\/)/.test(
    path
  ) &&
  !keep.has(path);

// Comments keep the old name: nobody sees them, and a changed line can conflict
// with the next AFFiNE update.
const comment = /^\s*(\/\/|\/?\*|<!--|\{\/\*|#)/;
export const renameCode = text =>
  text
    .split('\n')
    .map(line => (comment.test(line) ? line : renameText(line)))
    .join('\n');
