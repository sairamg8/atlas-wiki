import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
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

export const publicKey = createPublicKey({
  key: Buffer.from(
    fs
      .readFileSync(new URL('./update-public.txt', import.meta.url), 'utf8')
      .trim(),
    'base64'
  ),
  type: 'spki',
  format: 'der',
});

/** Without `expected`: a feed of any version. */
export function readFeed(file, expected) {
  const { payload, signature } = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (
    typeof payload !== 'string' ||
    typeof signature !== 'string' ||
    !verify(
      'sha256',
      Buffer.from(payload),
      publicKey,
      Buffer.from(signature, 'base64')
    )
  )
    throw new Error('Release signature verification failed');
  const feed = JSON.parse(payload);
  const { version } = feed;
  if (
    feed.product !== 'com.tessera.atlas.app' ||
    version !== (expected ?? version)
  )
    throw new Error('Wrong product or release version');
  const names = {
    apk: `Atlas-Wiki-${version}-android-arm64.apk`,
    rpm: `Atlas-Wiki-${version}-1.x86_64.rpm`,
    deb: `Atlas-Wiki_${version}_amd64.deb`,
  };
  if (
    Object.keys(feed.artifacts).length !== 3 ||
    Object.entries(names).some(
      ([type, name]) => feed.artifacts[type]?.name !== name
    )
  )
    throw new Error(
      'Publishing latest requires the full RPM, DEB and APK release'
    );
  return feed;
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
