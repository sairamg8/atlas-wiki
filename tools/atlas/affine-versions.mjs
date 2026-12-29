#!/usr/bin/env node
// The AFFiNE versions the app can switch to: stable and beta, never canary.
//   affine-versions.mjs <report-dir> <AFFiNE commit in atlas> <its label>
//   affine-versions.mjs compare <tag> <tag>     (prints below 0 when the first is older)
// Writes <report-dir>/versions.json for Settings > About > AFFiNE updates. Older
// versions with another database (database-paths.txt) are left out, because they
// could not open the notes.
import { execFileSync } from 'node:child_process';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function parts(tag = '') {
  const match = /^v(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(tag);
  // A release is newer than its betas.
  return match?.slice(1).map(part => Number(part ?? Infinity));
}

/** Below 0 when `a` is older than `b`; 0 when one of them is not a version. */
export function compareVersions(a, b) {
  const [left, right] = [parts(a), parts(b)];
  if (!left || !right) return 0;
  const at = left.findIndex((part, i) => part !== right[i]);
  return at < 0 ? 0 : left[at] - right[at];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, commit, label] = process.argv.slice(2);
  if (dir === 'compare') {
    console.log(compareVersions(commit, label));
    process.exit(0);
  }
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  const paths = readFileSync(
    new URL('database-paths.txt', import.meta.url),
    'utf8'
  )
    .trim()
    .split('\n');
  const database = ref =>
    git('ls-tree', '--format=%(objectname)', ref, '--', ...paths);
  const tags = git(
    'for-each-ref',
    '--format=%(refname:lstrip=2)',
    'refs/upstream-tags/'
  )
    .split('\n')
    .filter(parts)
    .sort((a, b) => compareVersions(b, a));

  const withCommit = option => {
    const names = git(
      'for-each-ref',
      `--${option}=${commit}`,
      '--format=%(refname:lstrip=2)',
      'refs/upstream-tags/'
    ).split('\n');
    return tags.filter(tag => names.includes(tag));
  };
  // One commit can have two names: v0.27.5 was v0.27.5-beta.11 before.
  const same = withCommit('points-at');
  const current = same[0] ?? label;
  // A canary commit has no version: compare with the newest one it contains.
  const canary = !parts(current);
  const at = canary ? withCommit('merged')[0] : current;

  const versions = [];
  for (const tag of tags) {
    if (tag === current || same.includes(tag)) continue;
    const older = compareVersions(tag, at) < 0 || (canary && tag === at);
    // The database only moves forward: from here on none fits.
    if (older && database('refs/upstream-tags/' + tag) !== database(commit))
      break;
    versions.push({ tag, older });
  }
  const file = join(dir, 'versions.json');
  writeFileSync(file + '.tmp', JSON.stringify({ current, versions }) + '\n');
  renameSync(file + '.tmp', file);
}
