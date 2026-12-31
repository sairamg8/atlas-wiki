import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { packagesOf, readSums, sha256 } from './release-checks.mjs';

export const RELEASE_REPO = 'sairamg8/atlas-wiki';
const RELEASES = `https://github.com/${RELEASE_REPO}/releases/`;

/** Downloads a file. False when the server has none. */
function get(address, file) {
  const status = execFileSync(
    'curl',
    ['-sSL', '--retry', '3', '-o', file, '-w', '%{http_code}', address],
    { encoding: 'utf8' }
  ).trim();
  if (status === '404') return false;
  if (status !== '200') throw new Error(`${address} answered ${status}`);
  return true;
}

/** The version that people have now. Nothing before the first release. */
export function newestRelease(dir) {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'public-sums.txt');
  if (!get(RELEASES + 'latest/download/SHA256SUMS.txt', file)) return;
  const sums = readSums(file);
  const version = [...sums.keys()]
    .join('\n')
    .match(/^Atlas-Wiki-(\d+\.\d+\.\d+)-1\.x86_64\.rpm$/m)?.[1];
  if (!version) throw new Error('The public release has no desktop app');
  return { version, sums };
}

/** Its complete desktop app. */
export function downloadRpm({ version, sums }, dir) {
  const [name] = packagesOf(version);
  const file = path.join(dir, name);
  if (
    !get(`${RELEASES}download/v${version}/${name}`, file) ||
    sha256(file) !== sums.get(name)
  )
    throw new Error('Could not get the public version ' + version);
  return file;
}
