import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { readFeed, sha256 } from './release-checks.mjs';

export const RELEASE_REPO = 'sairamg8/tessera-atlas-releases';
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

/** The signed feed of the version that people have now. Nothing before the first release. */
export function newestRelease(dir) {
  const file = path.join(dir, 'public.json');
  return get(RELEASES + 'latest/download/latest.json', file)
    ? readFeed(file)
    : undefined;
}

/** Its complete desktop app. */
export function downloadRpm({ version, artifacts: { rpm } }, dir) {
  const file = path.join(dir, rpm.name);
  if (
    !get(`${RELEASES}download/v${version}/${rpm.name}`, file) ||
    sha256(file) !== rpm.sha256
  )
    throw new Error('Could not get the public version ' + version);
  return file;
}
