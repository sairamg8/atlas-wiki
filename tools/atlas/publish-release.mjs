#!/usr/bin/env node
// Publish the packages in releases/ to the public releases-only GitHub
// repository that the apps' default update feed points at
// (DEFAULT_FEED in packages/frontend/core/src/modules/atlas-update/index.ts).
//
// Usage (on a machine with `gh` signed in, e.g. the Fedora host):
//   npm run release:publish            # publish releases/ as v<version>
//   npm run release:publish -- --dry   # verify and print the plan only
//
// Upload every asset to a draft before the release is made public and
// marked latest. Clients follow releases/latest/download/latest.json, so they
// never see a feed whose packages are not downloadable yet.
// The source archive and SHA256SUMS.txt are uploaded for AGPL-3.0 §6
// compliance; latest.json lists only the installable update packages.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { newestRelease, RELEASE_REPO } from './public-release.mjs';
import {
  checkSource,
  lockRelease,
  readFeed,
  releaseVersion,
  sha256,
} from './release-checks.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = join(root, 'releases');
const dry = process.argv.includes('--dry');

function fail(message) {
  console.error('publish-release: ' + message);
  process.exit(1);
}

if (process.argv.slice(2).some(arg => arg !== '--dry'))
  fail('Expected only --dry or no options');
lockRelease(root);
const feedPath = join(out, 'latest.json');
if (!existsSync(feedPath))
  fail('releases/latest.json missing: run npm run release first');
const version = releaseVersion(root);
const { artifacts, sourceSha256, previous } = readFeed(feedPath, version);
const files = [];
for (const [platform, pkg] of Object.entries(artifacts)) {
  const path = join(out, pkg.name);
  if (!existsSync(path)) fail(`${platform} package ${pkg.name} missing`);
  if (
    pkg.bytes <= 0 ||
    pkg.bytes > 1024 ** 3 ||
    statSync(path).size !== pkg.bytes
  )
    fail(`${pkg.name} size differs from latest.json`);
  const sha = sha256(path);
  if (sha !== pkg.sha256) fail(`${pkg.name} checksum differs from latest.json`);
  files.push(path);
}
if (files.length === 0) fail('latest.json lists no packages');

const sourceName = `Atlas-Wiki-${version}-source.tar.gz`;
const sourcePath = join(out, sourceName);
const sumsName = 'SHA256SUMS.txt';
const sumsPath = join(out, sumsName);
if (!existsSync(sourcePath))
  fail(`source archive ${sourceName} missing: run npm run release first`);
if (!existsSync(sumsPath))
  fail(`${sumsName} missing: run npm run release first`);
const expectedSums = new Map();
for (const line of readFileSync(sumsPath, 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([0-9a-f]{64}) {2}(.+)$/);
  if (!line) continue;
  if (!match || expectedSums.has(match[2]))
    fail('Invalid or duplicate checksum');
  expectedSums.set(match[2], match[1]);
}
if (
  expectedSums.size !== files.length + 2 ||
  expectedSums.get('latest.json') !== sha256(feedPath)
)
  fail('Invalid checksums or changed latest.json');
const sourceSha = sha256(sourcePath);
if (sourceSha256 !== sourceSha || expectedSums.get(sourceName) !== sourceSha)
  fail(`${sourceName} checksum missing or differs from ${sumsName}`);
for (const pkg of Object.values(artifacts)) {
  if (expectedSums.get(pkg.name) !== pkg.sha256)
    fail(`${pkg.name} checksum missing or differs from ${sumsName}`);
}
checkSource(
  root,
  sourcePath,
  execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim()
);
const allFiles = [...files, sourcePath, sumsPath, feedPath];
let uploadFiles = allFiles;
let draftId;

// The version that people have now is the one this release was checked with.
const newest = newestRelease(join(root, '.release-logs'))?.version;
if (newest !== previous && newest !== version)
  fail(
    `Atlas ${newest} is public, but this release was checked with ${previous ?? 'none'}. Run npm run release again`
  );

const tag = 'v' + version;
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
  `Atlas Wiki ${version}: ${files.length} packages, source archive and ${sumsName} verified`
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
    '--title',
    `Atlas Wiki ${version}`,
    '--notes',
    'Signed update feed: latest.json. Install from Settings > About > Updates, or download a package below. Corresponding AGPL-3.0-only source archive: ' +
      sourceName +
      '.'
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
if (!dry)
  // For tools/atlas/release-earlier.mjs.
  execFileSync('git', ['tag', '-f', 'atlas-' + tag], { cwd: root });
console.log(
  dry
    ? 'Dry run: nothing published.'
    : `Published: https://github.com/${RELEASE_REPO}/releases/tag/${tag}`
);
