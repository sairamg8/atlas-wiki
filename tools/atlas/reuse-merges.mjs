#!/usr/bin/env node
// Going back to an AFFiNE version, or forward to it again, meets the conflicts
// that were solved by hand when atlas last switched.
//   reuse-merges.mjs <atlas commit of the last switch> <AFFiNE commit before it> <wanted commit>
// Where the wanted AFFiNE has the same file as the one before that switch, undo
// what the switch did to our file. Every other conflict stays.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [last, before, wanted] = process.argv.slice(2);
// Their versions always move forward: resolve-overlays.mjs.
const manifests =
  /^(package\.json|packages\/frontend\/apps\/(android|electron)\/package\.json)$/;
const git = (...args) => {
  const { status, stdout } = spawnSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return { ok: status === 0, out: stdout };
};
const blob = (commit, path) => {
  const { ok, out } = git('rev-parse', '-q', '--verify', `${commit}:${path}`);
  return ok ? out.trim() : null;
};

const conflicts = git('diff', '--name-only', '--diff-filter=U', '-z').out;
for (const path of conflicts.split('\0').filter(Boolean)) {
  if (manifests.test(path)) continue;
  const known = blob(before, path);
  const [ours, base, theirs] = ['HEAD', last, `${last}^1`].map(commit =>
    blob(commit, path)
  );
  if (!known || known !== blob(wanted, path) || !ours || !base || !theirs)
    continue;
  const merged = git(
    'merge-file',
    '--object-id',
    '--stdout',
    ours,
    base,
    theirs
  );
  if (!merged.ok) continue;
  writeFileSync(path, merged.out);
  git('add', '--', path);
  console.log('Used the earlier merge of', path);
}
