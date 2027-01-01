import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// flock attaches to the open file description, shared with the child.
// Keep the descriptor open for the process lifetime, including on errors.
export function lockRelease(root) {
  const fd = fs.openSync(root, 'r');
  const result = spawnSync('flock', ['-n', '3'], {
    stdio: ['ignore', 'inherit', 'inherit', fd],
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error('Another release or publication is running');
  return fd;
}

export function releaseVersion(root) {
  const versions = [
    '',
    'packages/frontend/apps/electron',
    'packages/frontend/apps/android',
  ].map(
    dir =>
      JSON.parse(fs.readFileSync(path.join(root, dir, 'package.json'), 'utf8'))
        .version
  );
  const version = versions[0];
  if (
    typeof version !== 'string' ||
    !/^(0|[1-9]\d?)\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.test(version) ||
    versions.some(v => v !== version)
  )
    throw new Error(
      'Expected matching Atlas X.Y.Z versions in root, desktop and Android'
    );
  return version;
}

export const versionCode = version =>
  version.split('.').reduce((n, part) => n * 1000 + Number(part), 0);

export function sha256(file) {
  const hash = createHash('sha256');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  const fd = fs.openSync(file, 'r');
  try {
    let count;
    while ((count = fs.readSync(fd, buffer, 0, buffer.length, null)))
      hash.update(buffer.subarray(0, count));
    return hash.digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}

/** What a person can install. */
export const packagesOf = version => [
  `Atlas-Wiki-${version}-1.x86_64.rpm`,
  `Atlas-Wiki_${version}_amd64.deb`,
  `Atlas-Wiki-${version}-linux-x64.AppImage`,
  `Atlas-Wiki-${version}-linux-x64.tar.gz`,
  `Atlas-Wiki-${version}-android-arm64.apk`,
  `Atlas-Wiki-${version}-windows-x64.exe`,
];
export const sourceOf = version => `Atlas-Wiki-${version}-source.tar.gz`;

/** SHA256SUMS.txt: the checksum of each file. */
export function readSums(file) {
  const sums = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line) continue;
    const match = line.match(/^([0-9a-f]{64}) {2}(.+)$/);
    if (!match || sums.has(match[2]))
      throw new Error('Invalid or duplicate checksum');
    sums.set(match[2], match[1]);
  }
  return sums;
}

export function checkSource(root, archive, revision) {
  const digest = execFileSync(
    'bash',
    [
      '-ec',
      'set -o pipefail; git archive --format=tar.gz --prefix="$1" "$2" | sha256sum',
      'archive',
      path.basename(archive, '-source.tar.gz') + '/',
      revision,
    ],
    { cwd: root, encoding: 'utf8' }
  ).split(' ')[0];
  if (sha256(archive) !== digest)
    throw new Error('Source archive does not match the current commit');
}
