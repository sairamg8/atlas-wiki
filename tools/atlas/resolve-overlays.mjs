// Only reconcile the fork's version, translations, product name and the crates it
// removed, and keep its own front pages. Let Git reject any remaining conflict,
// including deletes, adds and mode changes.
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

import { localeDir, renameCode, showsName } from './brand-code.mjs';
import { normalizeLocale } from './normalize-locale.mjs';

const manifests = [
  'package.json',
  'packages/frontend/apps/android/package.json',
  'packages/frontend/apps/electron/package.json',
];
const options = { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 };
const git = (...args) => execFileSync('git', args, options);
const conflicts = new Map();
for (const entry of git('ls-files', '-u', '-z').split('\0')) {
  if (!entry) continue;
  const split = entry.indexOf('\t');
  const path = entry.slice(split + 1);
  const [mode, oid, stage] = entry.slice(0, split).split(' ');
  if (mode !== '100644') continue;
  if (!conflicts.has(path)) conflicts.set(path, {});
  conflicts.get(path)[stage] = oid;
}

function blob(text) {
  return execFileSync('git', ['hash-object', '-w', '--stdin'], {
    ...options,
    input: text,
  }).trim();
}

const isLocale = path =>
  path.startsWith(localeDir + '/') && path.endsWith('.json');

// AFFiNE's own crates stand next to the removed one and get a new version almost
// every month. A line that still needs the removed crate stops at guard_native.
const cargo = 'Cargo.toml';
const removedCrate = /^.*"\.\/packages\/(common|backend)\/native".*\n/gm;

function normalize(text, { manifest, version, license, path }) {
  if (path === cargo) return text.replace(removedCrate, '');
  if (!manifest)
    return isLocale(path) ? normalizeLocale(text) : renameCode(text);
  let result = text.replace(
    /("version"\s*:\s*)"[^"]+"/,
    '$1' + JSON.stringify(version)
  );
  if (JSON.parse(result).version !== version) {
    throw new Error('Cannot reconcile the version in ' + path);
  }
  if (license !== undefined && /"license"\s*:\s*"[^"]+"/.test(result)) {
    result = result.replace(
      /("license"\s*:\s*)"[^"]+"/,
      '$1' + JSON.stringify(license)
    );
    if (JSON.parse(result).license !== license) {
      throw new Error('Cannot reconcile the license in ' + path);
    }
  }
  return result;
}

for (const [path, stages] of conflicts) {
  if (!stages[1] || !stages[2] || !stages[3]) continue;
  // AFFiNE's changes to its own front pages do not belong in ours.
  if (['README.md', 'SECURITY.md', 'CHANGELOG.md', 'LICENSE'].includes(path)) {
    git('checkout', '--ours', '--', path);
    git('add', '--', path);
    conflicts.delete(path);
    continue;
  }
  const manifest = manifests.includes(path);
  if (!manifest && path !== cargo && !isLocale(path) && !showsName(path))
    continue;
  const [ancestor, local, incoming] = [1, 2, 3].map(n =>
    git('cat-file', 'blob', stages[n])
  );
  const localJson = manifest ? JSON.parse(local) : undefined;
  const version = localJson?.version;
  const license = localJson?.license;
  const ctx = { manifest, version, license, path };

  const result = spawnSync(
    'git',
    [
      'merge-file',
      '--object-id',
      '--stdout',
      stages[2],
      blob(normalize(ancestor, ctx)),
      blob(normalize(incoming, ctx)),
    ],
    options
  );
  if (result.status !== 0) continue;
  if (path.endsWith('.json')) JSON.parse(result.stdout);
  writeFileSync(path, result.stdout);
  git('add', '--', path);
  conflicts.delete(path);
  console.log('Reconciled branding or version in', path);
}

const i18nCompleteness = 'packages/frontend/i18n/src/i18n-completenesses.json';
if (conflicts.has(i18nCompleteness) && ![...conflicts.keys()].some(isLocale)) {
  const files = readdirSync(localeDir)
    .filter(file => file.endsWith('.json'))
    .sort();
  const langs = Object.fromEntries(
    files.map(file => [
      file.slice(0, -5),
      JSON.parse(readFileSync(`${localeDir}/${file}`, 'utf8')),
    ])
  );
  const base = Object.keys(langs.en).length;
  const completenesses = {};
  for (const key of Object.keys(langs)) {
    const [langPart, variantPart] = key.split('-');
    const count = Object.keys(
      variantPart && langs[langPart]
        ? { ...langs[langPart], ...langs[key] }
        : langs[key]
    ).length;
    completenesses[key] = Math.min(Math.ceil((count / base) * 100), 100);
  }
  writeFileSync(
    i18nCompleteness,
    JSON.stringify(completenesses, null, 2) + '\n'
  );
  git('add', '--', i18nCompleteness);
  conflicts.delete(i18nCompleteness);
  console.log('Regenerated', i18nCompleteness);
}

// Even a conflict-free merge must preserve identity and the commands
// used to check and build releases.
for (const file of manifests) {
  if (conflicts.has(file)) continue;
  const previous = JSON.parse(git('show', 'HEAD:' + file));
  const next = JSON.parse(readFileSync(file, 'utf8'));
  for (const key of ['name', 'desktopName', 'version', 'license']) {
    if (previous[key] !== next[key])
      throw new Error('Review ' + key + ' in ' + file);
  }
  for (const name of ['release', 'typecheck', 'lint:ox', 'test']) {
    if (previous.scripts?.[name] !== next.scripts?.[name])
      throw new Error('Review script ' + name + ' in ' + file);
  }
}
