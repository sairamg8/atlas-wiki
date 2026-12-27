import { createHash, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function writeReleaseFeed(out, version, files) {
  const artifacts = {};
  for (const name of files) {
    const platform = name.split('.').at(-1);
    if (!['rpm', 'deb', 'apk'].includes(platform)) continue;
    const path = join(out, name);
    artifacts[platform] = {
      name,
      bytes: statSync(path).size,
      sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
    };
  }
  const payload = JSON.stringify({
    product: 'com.tessera.atlas.app',
    version,
    artifacts,
  });
  const privateKey = readFileSync(
    new URL('../../.keys/atlas-update.pem', import.meta.url)
  );
  const key = createPublicKey({
    key: Buffer.from(
      readFileSync(
        new URL('./update-public.txt', import.meta.url),
        'utf8'
      ).trim(),
      'base64'
    ),
    type: 'spki',
    format: 'der',
  });
  const signature = sign('sha256', Buffer.from(payload), privateKey);
  if (!verify('sha256', Buffer.from(payload), key, signature))
    throw new Error('Release key does not match the installed clients');
  writeFileSync(
    join(out, 'latest.json'),
    JSON.stringify({ payload, signature: signature.toString('base64') }) + '\n'
  );
}
