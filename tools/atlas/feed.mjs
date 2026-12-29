import { sign, verify } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { publicKey, sha256 } from './release-checks.mjs';

/** `previous`: the public version that this one was checked with, there and back. */
export function writeReleaseFeed(out, version, files, updateKey, previous) {
  const artifacts = {};
  for (const name of files) {
    const platform = name.split('.').at(-1);
    if (!['rpm', 'deb', 'apk'].includes(platform)) continue;
    const path = join(out, name);
    artifacts[platform] = {
      name,
      bytes: statSync(path).size,
      sha256: sha256(path),
    };
  }
  const payload = JSON.stringify({
    product: 'com.tessera.atlas.app',
    version,
    previous,
    artifacts,
    sourceSha256: sha256(join(out, `Atlas-Wiki-${version}-source.tar.gz`)),
  });
  const privateKey = readFileSync(updateKey);
  const signature = sign('sha256', Buffer.from(payload), privateKey);
  if (!verify('sha256', Buffer.from(payload), publicKey, signature))
    throw new Error('Release key does not match the installed clients');
  writeFileSync(
    join(out, 'latest.json'),
    JSON.stringify({ payload, signature: signature.toString('base64') }) + '\n'
  );
}
