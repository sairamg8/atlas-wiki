import { execFile, spawn } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
} from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { NamespaceHandlers } from './type';

// "AFFiNE updates" panel in desktop Settings: shows the live state of
// tools/atlas/upstream-sync.sh (written by tools/atlas/sync-status.mjs) and
// starts a dry run. Only on the machine that holds the Atlas repository; the
// path is the repository this app was built from.
declare const __ATLAS_REPO_ROOT__: string;

export type UpstreamChannel = 'stable' | 'beta' | 'canary';
/** The AFFiNE line the daily check follows and offers (tools/atlas/scheduled.sh). */
export type FollowedChannel = 'stable' | 'beta';
const FOLLOWED = new Set<FollowedChannel>(['stable', 'beta']);
/** The exact release the user saw when choosing Update. */
export type ApprovedRelease = { tag: string; tip: string };

function toFollowed(text: string): FollowedChannel {
  const value = text.trim() as FollowedChannel;
  return FOLLOWED.has(value) ? value : 'stable';
}

export async function readFollowedChannel(
  dir: string
): Promise<FollowedChannel> {
  return toFollowed(
    await readFile(join(dir, 'channel'), 'utf8').catch(() => '')
  );
}

/** Saves the followed line; an offer from the other line no longer applies. */
export async function setFollowedChannel(
  channel: FollowedChannel,
  root: string | null = repoRoot()
) {
  if (!root) throw new Error('The Atlas repository is not on this computer');
  if (!FOLLOWED.has(channel)) throw new Error('Unknown channel');
  const dir = join(root, '.atlas-sync');
  mkdirSync(dir, { recursive: true });
  await writeFile(join(dir, 'channel'), channel + '\n');
  const offer = await readFile(join(dir, 'offer.json'), 'utf8')
    .then(text => JSON.parse(text))
    .catch(() => null);
  if (offer && offer.channel !== channel)
    await rm(join(dir, 'offer.json'), { force: true });
}
const CHANNELS = new Set<UpstreamChannel>(['stable', 'beta', 'canary']);

export function repoRoot(root: string = __ATLAS_REPO_ROOT__) {
  return root && existsSync(join(root, 'tools/atlas/upstream-sync.sh'))
    ? root
    : null;
}

/** The scripts hold one of these for as long as they run (flock). */
async function scriptRuns(dir: string) {
  const held = (name: string) =>
    new Promise<boolean>(resolve => {
      const file = join(dir, name);
      if (!existsSync(file)) return resolve(false);
      execFile('flock', ['-n', '-s', file, 'true'], error =>
        // 1 is "locked". Without the flock command, believe the status.
        resolve(error !== null)
      );
    });
  return (await held('sync.lock')) || (await held('update.lock'));
}

async function readStatus(dir: string) {
  const read = () =>
    readFile(join(dir, 'status.json'), 'utf8')
      .then(text => JSON.parse(text))
      .catch(() => null);
  const status = await read();
  if (status?.state !== 'running' || (await scriptRuns(dir))) return status;
  // It may have ended in between. Otherwise a power cut or shutdown ended it.
  const latest = await read();
  if (latest?.state !== 'running') return latest;
  return {
    ...latest,
    state: 'stopped',
    message: 'Stopped before it was finished',
    finishedAt: latest.steps?.at(-1)?.startedAt ?? latest.startedAt,
  };
}

export async function readUpstreamStatus(root: string | null = repoRoot()) {
  if (!root) return { available: false as const };
  const dir = join(root, '.atlas-sync');
  const status = await readStatus(dir);
  const history = await readFile(join(dir, 'history.jsonl'), 'utf8')
    .then(text =>
      text
        .split('\n')
        .filter(Boolean)
        .slice(-10)
        .reverse()
        .map(line => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
    )
    .catch(() => []);
  // A newer AFFiNE release that passed a dry run, waiting for Update / Not now.
  const saved = await readFile(join(dir, 'offer.json'), 'utf8')
    .then(text => JSON.parse(text))
    .catch(() => null);
  const followed = await readFollowedChannel(dir);
  // Only the followed line is ever offered.
  const offer = saved?.channel === followed ? saved : null;
  // Merged, but the build or the upload failed.
  const unpublished = existsSync(join(dir, 'unpublished.json'));
  return {
    available: true as const,
    status,
    history,
    offer,
    followed,
    unpublished,
  };
}

/** Starts a background script that writes to `logPath` and outlives the app. */
function startLogged(
  spawnImpl: typeof spawn,
  args: string[],
  root: string,
  logPath: string,
  env?: NodeJS.ProcessEnv
) {
  const log = openSync(logPath, 'a');
  try {
    spawnImpl('bash', args, {
      cwd: root,
      detached: true,
      stdio: ['ignore', log, log],
      ...(env ? { env } : {}),
    }).unref();
  } finally {
    // The child has its own copy; ours would stay open until the app quits.
    closeSync(log);
  }
}

/** Starts `upstream-sync.sh dry-run` in the background; status.json shows progress. */
export function startDryRun(
  channel: UpstreamChannel,
  root: string | null = repoRoot(),
  spawnImpl: typeof spawn = spawn
) {
  if (!root) throw new Error('The Atlas repository is not on this computer');
  if (!CHANNELS.has(channel)) throw new Error('Unknown channel');
  mkdirSync(join(root, '.atlas-sync'), { recursive: true });
  // Node 22 comes from nvm, as in tools/atlas/scheduled.sh. The script's own
  // lock refuses a second run ("Another upstream check is active").
  startLogged(
    spawnImpl,
    [
      '-c',
      '[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" && nvm use 22 >/dev/null; exec tools/atlas/upstream-sync.sh dry-run',
    ],
    root,
    join(root, '.atlas-sync', 'app-dry-run.log'),
    { ...process.env, ATLAS_SYNC_CHANNEL: channel }
  );
}

function readTextSync(path: string) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

/**
 * Update: merge the offered AFFiNE release, build and publish
 * (tools/atlas/update-and-publish.sh). Progress shows in status.json.
 * `approved` is the release on the button the user pressed. The offer may have
 * been replaced since, so anything else is refused; the script and
 * upstream-sync.sh check the same commit again before merging.
 */
export function startUpdate(
  approved: ApprovedRelease,
  root: string | null = repoRoot(),
  spawnImpl: typeof spawn = spawn
) {
  if (!root) throw new Error('The Atlas repository is not on this computer');
  const dir = join(root, '.atlas-sync');
  const saved = readTextSync(join(dir, 'offer.json'));
  if (!saved) throw new Error('No AFFiNE update is waiting');
  const offer = JSON.parse(saved);
  if (
    !approved?.tag ||
    !approved.tip ||
    offer.tag !== approved.tag ||
    offer.tip !== approved.tip ||
    offer.channel !== toFollowed(readTextSync(join(dir, 'channel')))
  )
    throw new Error(
      'The AFFiNE release on offer has changed. Review it in Settings > About > AFFiNE updates'
    );
  startLogged(
    spawnImpl,
    ['tools/atlas/update-and-publish.sh', offer.tag, offer.tip],
    root,
    join(dir, 'app-update.log')
  );
}

/** Builds and publishes a release that was merged already, but not published. */
export function startPublish(
  root: string | null = repoRoot(),
  spawnImpl: typeof spawn = spawn
) {
  if (!root) throw new Error('The Atlas repository is not on this computer');
  const dir = join(root, '.atlas-sync');
  if (!existsSync(join(dir, 'unpublished.json')))
    throw new Error('Nothing is waiting to be published');
  startLogged(
    spawnImpl,
    ['tools/atlas/update-and-publish.sh', '--publish'],
    root,
    join(dir, 'app-update.log')
  );
}

export const atlasUpstreamHandlers = {
  status: async () => readUpstreamStatus(),
  dryRun: async (_event, channel: UpstreamChannel) => {
    startDryRun(channel);
  },
  update: async (_event, approved: ApprovedRelease) => {
    startUpdate(approved);
  },
  publish: async () => startPublish(),
  follow: async (_event, channel: FollowedChannel) =>
    setFollowedChannel(channel),
} satisfies NamespaceHandlers;
