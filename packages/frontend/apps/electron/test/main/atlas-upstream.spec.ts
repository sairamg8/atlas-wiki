import { spawn as realSpawn } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  fstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import {
  atlasUpstreamHandlers,
  lookForVersions,
  readUpstreamStatus,
  repoRoot,
  setFollowedChannel,
  startDryRun,
  startPublish,
  startUpdate,
} from '../../src/main/atlas-upstream';

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-upstream-'));
  mkdirSync(join(root, 'tools/atlas'), { recursive: true });
  writeFileSync(join(root, 'tools/atlas/upstream-sync.sh'), '', {
    mode: 0o755,
  });
  return root;
}

it('is only available where the Atlas repository exists', async () => {
  expect(repoRoot('')).toBeNull();
  expect(repoRoot(join(tmpdir(), 'no-such-atlas-repo'))).toBeNull();
  expect(await readUpstreamStatus(null)).toEqual({ available: false });
  const root = repo();
  expect(repoRoot(root)).toBe(root);
  expect(await readUpstreamStatus(root)).toEqual({
    available: true,
    status: null,
    history: [],
    offer: null,
    followed: 'stable',
    versions: null,
    unpublished: false,
  });
});

it('reads the live status and the newest history first', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  writeFileSync(
    join(root, '.atlas-sync/status.json'),
    JSON.stringify({ state: 'running', steps: [{ name: 'tsc' }] })
  );
  writeFileSync(
    join(root, '.atlas-sync/history.jsonl'),
    '{"tag":"v1"}\nnot json\n{"tag":"v2"}\n'
  );
  // The script holds this lock while it runs.
  const script = realSpawn('flock', [
    join(root, '.atlas-sync/sync.lock'),
    'bash',
    '-c',
    'echo ready; exec sleep 60',
  ]);
  await once(script.stdout, 'data');
  const result = await readUpstreamStatus(root);
  expect(result.available && result.status.state).toBe('running');
  expect(result.available && result.history).toEqual([
    { tag: 'v2' },
    { tag: 'v1' },
  ]);

  // The computer was switched off in the middle of it.
  realSpawn('pkill', ['-P', String(script.pid)]);
  await once(script, 'close');
  const later = await readUpstreamStatus(root);
  expect(later.available && later.status).toMatchObject({
    state: 'stopped',
    message: 'Stopped before it was finished',
  });
});

it('builds a merged release again when it was not published', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  const spawn = vi.fn(() => ({ unref: vi.fn() }));
  expect(() => startPublish(root, spawn as never)).toThrow('Nothing');
  writeFileSync(join(root, '.atlas-sync/unpublished.json'), '{}');
  const result = await readUpstreamStatus(root);
  expect(result.available && result.unpublished).toBe(true);
  startPublish(root, spawn as never);
  expect(spawn).toHaveBeenCalledExactlyOnceWith(
    'bash',
    ['tools/atlas/update-and-publish.sh', '--publish'],
    expect.objectContaining({ cwd: root, detached: true })
  );
});

it('looks for versions with the script and passes its reason on', async () => {
  const root = repo();
  const script = join(root, 'tools/atlas/upstream-sync.sh');
  mkdirSync(join(root, '.atlas-sync'));
  const list = {
    current: 'v1.0.0',
    versions: [{ tag: 'v1.1.0', older: false }],
  };
  writeFileSync(
    script,
    `#!/bin/sh\n[ "$*" = versions ] && echo '${JSON.stringify(list)}' > .atlas-sync/versions.json\n`
  );
  await lookForVersions(root);
  const result = await readUpstreamStatus(root);
  expect(result.available && result.versions).toEqual(list);
  writeFileSync(
    script,
    '#!/bin/sh\necho detail >&2\necho "Fetch failed" >&2\nexit 1\n'
  );
  await expect(lookForVersions(root)).rejects.toThrow(/^Fetch failed$/);
  await expect(lookForVersions(null)).rejects.toThrow('not on this computer');
});

it('starts a detached dry run of the chosen version, newer or older', () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  writeFileSync(join(root, '.atlas-sync/channel'), 'beta\n');
  const offer = join(root, '.atlas-sync/offer.json');
  writeFileSync(offer, '{}');
  const unref = vi.fn();
  const spawn = vi.fn(() => ({ unref }));
  startDryRun('v0.27.5-beta.8', root, spawn as never);
  const [cmd, args, options] = spawn.mock.calls[0] as unknown as [
    string,
    string[],
    { cwd: string; detached: boolean; env: Record<string, string> },
  ];
  expect(cmd).toBe('bash');
  expect(args[1]).toContain('tools/atlas/upstream-sync.sh "$@"');
  expect(args.slice(3)).toEqual([
    'dry-run',
    'refs/upstream-tags/v0.27.5-beta.8',
  ]);
  expect(options.cwd).toBe(root);
  expect(options.detached).toBe(true);
  expect(options.env.ATLAS_SYNC_CHANNEL).toBe('beta');
  expect(options.env.ATLAS_SYNC_PICKED).toBe('1');
  expect(unref).toHaveBeenCalled();
  // Another version is wanted now.
  expect(existsSync(offer)).toBe(false);
  for (const tag of ['canary', 'v2026.12.16-canary.905', 'v1.0.0; reboot'])
    expect(() => startDryRun(tag, root, spawn as never)).toThrow(
      'stable or beta version'
    );
  expect(spawn).toHaveBeenCalledTimes(1);
  expect(() => startDryRun('v1.0.0', null, spawn as never)).toThrow(
    'not on this computer'
  );
});

it('starts Update only when a passing AFFiNE release is on offer', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  const unref = vi.fn();
  const spawn = vi.fn(() => ({ unref }));
  const approved = { tag: 'v0.27.5', tip: 'aaa111' };
  expect(() => startUpdate(approved, root, spawn as never)).toThrow(
    'No AFFiNE update'
  );
  writeFileSync(
    join(root, '.atlas-sync/offer.json'),
    JSON.stringify({ ...approved, channel: 'stable' })
  );
  const result = await readUpstreamStatus(root);
  expect(result.available && result.offer.tag).toBe('v0.27.5');
  startUpdate(approved, root, spawn as never);
  expect(spawn.mock.calls[0]).toEqual([
    'bash',
    ['tools/atlas/update-and-publish.sh', 'v0.27.5', 'aaa111'],
    expect.objectContaining({ cwd: root, detached: true }),
  ]);
  expect(unref).toHaveBeenCalled();
});

it('refuses an Update for a release that is no longer on offer', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  const spawn = vi.fn();
  const put = (offer: object) =>
    writeFileSync(join(root, '.atlas-sync/offer.json'), JSON.stringify(offer));
  const refuse = (approved: unknown) =>
    expect(() => startUpdate(approved as never, root, spawn as never)).toThrow(
      'has changed'
    );
  const stable = { tag: 'v1.2.0', tip: 'aaa' };
  const beta = { tag: 'v1.3.0-beta.1', tip: 'bbb' };
  // The stable prompt is still on screen; the user switched to Beta meanwhile.
  await setFollowedChannel('beta', root);
  put({ ...beta, channel: 'beta' });
  refuse(stable);
  refuse(undefined);
  // The same tag now names another commit.
  refuse({ ...beta, tip: 'ccc' });
  // An offer from a line that is not followed.
  put({ ...stable, channel: 'stable' });
  refuse(stable);
  expect(spawn).not.toHaveBeenCalled();
});

it('shows only an offer from the followed AFFiNE line', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  writeFileSync(
    join(root, '.atlas-sync/offer.json'),
    JSON.stringify({ tag: '168c75c38729', tip: 'x', channel: 'canary' })
  );
  const result = await readUpstreamStatus(root);
  expect(result.available && result.followed).toBe('stable');
  expect(result.available && result.offer).toBeNull();
});

it('closes its own copy of the log file; the script still writes to it', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  writeFileSync(
    join(root, '.atlas-sync/offer.json'),
    JSON.stringify({ tag: 'v1', tip: 'aaa', channel: 'stable' })
  );
  const logs: number[] = [];
  const exits: Promise<unknown>[] = [];
  const spawn = (_cmd: string, _args: string[], options: never) => {
    logs.push((options as { stdio: number[] }).stdio[1]);
    const child = realSpawn('/bin/echo', ['from the script'], options);
    exits.push(once(child, 'close'));
    return child;
  };
  startUpdate({ tag: 'v1', tip: 'aaa' }, root, spawn as never);
  startDryRun('v1.0.0', root, spawn as never);
  const failing = (_cmd: string, _args: string[], options: never) => {
    logs.push((options as { stdio: number[] }).stdio[1]);
    throw new Error('no bash');
  };
  expect(() => startDryRun('v1.0.0', root, failing as never)).toThrow(
    'no bash'
  );
  // Checked before anything else can reuse the descriptor numbers.
  for (const fd of logs) expect(() => fstatSync(fd)).toThrow('EBADF');
  await Promise.all(exits);
  for (const name of ['app-dry-run.log', 'app-update.log'])
    expect(readFileSync(join(root, '.atlas-sync', name), 'utf8')).toBe(
      'from the script\n'
    );
});

it('saves the followed AFFiNE line and drops an offer from the other line', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  const offer = join(root, '.atlas-sync/offer.json');
  writeFileSync(offer, JSON.stringify({ tag: 'v1.0.0', channel: 'stable' }));
  await setFollowedChannel('stable', root);
  expect(existsSync(offer)).toBe(true);
  await setFollowedChannel('beta', root);
  expect(readFileSync(join(root, '.atlas-sync/channel'), 'utf8')).toBe(
    'beta\n'
  );
  expect(existsSync(offer)).toBe(false);
  const result = await readUpstreamStatus(root);
  expect(result.available && result.followed).toBe('beta');
  await expect(setFollowedChannel('canary' as never, root)).rejects.toThrow(
    'Unknown channel'
  );
});

it('starts a dry run and an update after a look that still runs', async () => {
  const root = repo();
  mkdirSync(join(root, '.atlas-sync'));
  const ran = join(root, '.atlas-sync/ran');
  const locked = (name: string) => `#!/bin/bash
exec 9>.atlas-sync/sync.lock
flock -n 9 || { echo 'Another upstream check is active' >&2; exit 1; }
[ "$1" != versions ] || sleep 0.5
echo "${name} $1" >> .atlas-sync/ran
`;
  for (const name of ['upstream-sync', 'update-and-publish'])
    writeFileSync(join(root, `tools/atlas/${name}.sh`), locked(name), {
      mode: 0o755,
    });
  vi.stubGlobal('__ATLAS_REPO_ROOT__', root);
  const { look, dryRun, update } = atlasUpstreamHandlers;
  // Two tabs may look at the same time.
  const looks = Promise.all([look(null as never), look(null as never)]);
  await dryRun(null as never, 'v1.0.0');
  await looks;
  const lines = () => readFileSync(ran, 'utf8').trim().split('\n');
  await vi.waitFor(() =>
    expect(lines()).toEqual(['upstream-sync versions', 'upstream-sync dry-run'])
  );
  const offer = { tag: 'v1.0.0', tip: 'aaa', channel: 'stable' };
  writeFileSync(join(root, '.atlas-sync/offer.json'), JSON.stringify(offer));
  const again = look(null as never);
  await update(null as never, offer);
  await again;
  await vi.waitFor(() =>
    expect(lines().at(-1)).toBe('update-and-publish v1.0.0')
  );
  vi.unstubAllGlobals();
});
