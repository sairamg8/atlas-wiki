#!/usr/bin/env node
// Publish the packages in releases/ to the public releases-only GitHub
// repository that the apps' default update feed points at
// (DEFAULT_FEED in packages/frontend/core/src/modules/atlas-update/index.ts).
//
// Usage (on a machine with `gh` signed in, e.g. the Fedora host):
//   npm run release:publish            # publish releases/ as v<version>
//   npm run release:publish -- --dry   # verify and print the plan only
//
// Order matters: the release is created as a draft with the packages, then
// latest.json is uploaded, and only then is the release made public and
// marked latest. Clients follow releases/latest/download/latest.json, so they
// never see a feed whose packages are not downloadable yet.
// The source archive and SHA256SUMS.txt are uploaded for AGPL-3.0 §6
// compliance; latest.json lists only the installable update packages.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const RELEASE_REPO = 'sairamg8/tessera-atlas-releases';
const root = new URL('../../', import.meta.url).pathname;
const out = join(root, 'releases');
const dry = process.argv.includes('--dry');

function fail(message) {
  console.error('publish-release: ' + message);
  process.exit(1);
}

const feedPath = join(out, 'latest.json');
if (!existsSync(feedPath))
  fail('releases/latest.json missing: run npm run release first');
const { payload } = JSON.parse(readFileSync(feedPath, 'utf8'));
const { version, artifacts } = JSON.parse(payload);
const files = [];
for (const [platform, pkg] of Object.entries(artifacts)) {
  const path = join(out, pkg.name);
  if (!existsSync(path)) fail(`${platform} package ${pkg.name} missing`);
  if (statSync(path).size !== pkg.bytes)
    fail(`${pkg.name} size differs from latest.json`);
  const sha = createHash('sha256').update(readFileSync(path)).digest('hex');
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
  if (match) expectedSums.set(match[2], match[1]);
}
const sourceSha = createHash('sha256')
  .update(readFileSync(sourcePath))
  .digest('hex');
if (expectedSums.get(sourceName) !== sourceSha)
  fail(`${sourceName} checksum missing or differs from ${sumsName}`);
for (const pkg of Object.values(artifacts)) {
  if (expectedSums.get(pkg.name) !== pkg.sha256)
    fail(`${pkg.name} checksum missing or differs from ${sumsName}`);
}
const uploadFiles = [...files, sourcePath, sumsPath];

const tag = 'v' + version;
const gh = (...args) => {
  console.log(
    '$ gh ' + args.map(a => (a.includes(' ') ? JSON.stringify(a) : a)).join(' ')
  );
  if (dry) return;
  // Inside the distrobox gh lives on the host.
  const hasGh =
    spawnSync('gh', ['--version'], { stdio: 'ignore' }).status === 0;
  if (hasGh) execFileSync('gh', args, { stdio: 'inherit' });
  else
    execFileSync('distrobox-host-exec', ['gh', ...args], { stdio: 'inherit' });
};

console.log(
  `Atlas Wiki ${version}: ${files.length} packages, source archive and ${sumsName} verified`
);
gh(
  'release',
  'create',
  tag,
  ...uploadFiles,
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
gh('release', 'upload', tag, feedPath, '--repo', RELEASE_REPO);
gh('release', 'edit', tag, '--repo', RELEASE_REPO, '--draft=false', '--latest');
console.log(
  dry
    ? 'Dry run: nothing published.'
    : `Published: https://github.com/${RELEASE_REPO}/releases/tag/${tag}`
);
