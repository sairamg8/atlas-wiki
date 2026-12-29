#!/usr/bin/env node
// Brings an earlier version back for every device, phones too. Android never installs
// a lower version number, so the complete code of that version gets a new number:
//
//   node tools/atlas/release-earlier.mjs 1.2.0
//   npm run release && npm run release:publish
//
// The release checks that this code works with the data of the version that people have
// now. `git revert` of the new commit brings the later code back.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { releaseVersion } from './release-checks.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const [version] = process.argv.slice(2);
const tag = 'atlas-v' + version;

if (git('status', '--porcelain')) throw new Error('Commit your changes first');
if (!version || !git('tag', '--list', tag))
  throw new Error(
    'Choose a published version: ' + git('tag', '--list', 'atlas-v*')
  );
const next = releaseVersion(root).replace(/\d+$/, n => String(Number(n) + 1));
git('restore', `--source=${tag}`, '--staged', '--worktree', '--', ':/');
execFileSync('node', ['tools/atlas/version.mjs', next], { cwd: root });
git(
  'commit',
  '--no-verify',
  '-am',
  `release: Atlas ${version} again, as ${next}`
);
console.log(`Atlas ${next} has the code of ${version}`);
