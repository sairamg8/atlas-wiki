#!/usr/bin/env node
// Publish the packages in release/ as a release of the public GitHub repository.
//
// Usage (on a machine with `gh` signed in, e.g. the Fedora host):
//   npm run release:publish            # publish release/ as v<version>
//   npm run release:publish -- --dry   # verify and print the plan only
//
// Upload every asset to a draft before the release is made public and
// marked latest. The source archive is uploaded for AGPL-3.0 §6 compliance.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { newestRelease, RELEASE_REPO } from './public-release.mjs';
import {
  checkSource,
  lockRelease,
  packagesOf,
  readSums,
  releaseVersion,
  sha256,
  sourceOf,
  versionCode,
} from './release-checks.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = join(
  root,
  process.env.ATLAS_RELEASE_CI === '1' ? 'releases' : 'release'
);
const dry = process.argv.includes('--dry');

function fail(message) {
  console.error('publish-release: ' + message);
  process.exit(1);
}

if (process.argv.slice(2).some(arg => arg !== '--dry'))
  fail('Expected only --dry or no options');
lockRelease(root);
const version = releaseVersion(root);
const sumsName = 'SHA256SUMS.txt';
const sumsPath = join(out, sumsName);
if (!existsSync(sumsPath))
  fail(`${sumsName} missing: run npm run release first`);
const sums = readSums(sumsPath);
const packages = packagesOf(version);
const sourceName = sourceOf(version);
const names = [...packages, sourceName];
if (sums.size !== names.length || names.some(name => !sums.has(name)))
  fail(`Publishing requires all of these files: ${names.join(', ')}`);
for (const name of names) {
  const path = join(out, name);
  if (!existsSync(path) || sha256(path) !== sums.get(name))
    fail(`${name} is missing or differs from ${sumsName}`);
}
const sourcePath = join(out, sourceName);
const sourceSha = sums.get(sourceName);
checkSource(
  root,
  sourcePath,
  execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim()
);
const allFiles = [...names, sumsName].map(name => join(out, name));
let uploadFiles = allFiles;
let draftId;

const newest = newestRelease(join(root, '.release-logs'))?.version;
if (newest && versionCode(newest) > versionCode(version))
  fail(`Atlas ${newest} is public already`);

const tag = 'v' + version;
const notesPath = `docs/atlas/release-notes/${version}.md`;
const notes = execFileSync('git', ['show', 'HEAD:' + notesPath], {
  cwd: root,
  encoding: 'utf8',
}).trim();
if (!notes) fail('Empty release notes: ' + notesPath);
const hasGh =
  !dry && spawnSync('gh', ['--version'], { stdio: 'ignore' }).status === 0;
const gh = (...args) => {
  console.log(
    '$ gh ' + args.map(a => (a.includes(' ') ? JSON.stringify(a) : a)).join(' ')
  );
  if (dry) return;
  const options = { cwd: root };
  return hasGh
    ? execFileSync('gh', args, options).toString()
    : execFileSync('distrobox-host-exec', ['gh', ...args], options).toString();
};

console.log(
  `Atlas Wiki ${version}: ${packages.length} packages, source archive and ${sumsName} verified`
);
// Only resume a draft created here for the same source snapshot.
const state = join(root, '.atlas-sync', `draft-${tag}.json`);
const resume = !dry && existsSync(state);
if (!resume) {
  gh(
    'release',
    'create',
    tag,
    '--repo',
    RELEASE_REPO,
    '--draft',
    '--target',
    process.env.ATLAS_RELEASE_TARGET ||
      execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root }).toString().trim(),
    '--title',
    `Atlas Wiki ${version}`,
    '--notes',
    `${notes}\n\nCorresponding AGPL-3.0-only source archive: ${sourceName}.`
  );
}
if (!dry) {
  const draft = JSON.parse(
    gh(
      'release',
      'view',
      tag,
      '--repo',
      RELEASE_REPO,
      '--json',
      'databaseId,isDraft,tagName,assets'
    )
  );
  // A retry may find it published: only the answer to the last step was lost.
  const published = resume && !draft.isDraft;
  if (
    (!draft.isDraft && !published) ||
    !draft.databaseId ||
    draft.tagName !== tag
  )
    fail('Expected an unpublished draft for ' + tag);
  draftId = draft.databaseId;
  const identity = JSON.stringify({
    repo: RELEASE_REPO,
    id: draft.databaseId,
    sourceSha,
  });
  if (resume && readFileSync(state, 'utf8') !== identity)
    fail('Draft or source changed. Review the draft before retrying.');
  const assets = draft.assets.length
    ? JSON.parse(
        gh('api', `repos/${RELEASE_REPO}/releases/${draft.databaseId}/assets`)
      )
    : [];
  if (assets.length !== draft.assets.length)
    fail('Review draft asset list before retrying');
  for (const asset of assets) {
    const file = uploadFiles.find(file => basename(file) === asset.name);
    if (!file || asset.digest !== 'sha256:' + sha256(file))
      fail('Review the existing draft asset before retrying: ' + asset.name);
    uploadFiles = uploadFiles.filter(item => item !== file);
  }
  if (published && uploadFiles.length)
    fail('The published release lacks files. Review it on GitHub');
  mkdirSync(join(root, '.atlas-sync'), { recursive: true });
  writeFileSync(state, identity);
}
if (uploadFiles.length)
  gh('release', 'upload', tag, ...uploadFiles, '--repo', RELEASE_REPO);
if (!dry) {
  const assets = JSON.parse(
    gh('api', `repos/${RELEASE_REPO}/releases/${draftId}/assets`)
  );
  if (
    assets.length !== allFiles.length ||
    allFiles.some(
      file =>
        !assets.some(
          asset =>
            asset.state === 'uploaded' &&
            asset.name === basename(file) &&
            asset.digest === 'sha256:' + sha256(file)
        )
    )
  )
    fail(
      'Draft assets do not match local release. Kept the draft unpublished.'
    );
}
gh('release', 'edit', tag, '--repo', RELEASE_REPO, '--draft=false', '--latest');
console.log(
  dry
    ? 'Dry run: nothing published.'
    : `Published: https://github.com/${RELEASE_REPO}/releases/tag/${tag}`
);
