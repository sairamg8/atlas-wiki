import { expect, it, vi } from 'vitest';

import {
  dryRunAndInstall,
  InstallCancelled,
  type Runner,
} from '../../src/main/atlas-update-install';

function fake(codes: number[]) {
  const calls: string[] = [];
  const runner: Runner = async (file, args) => {
    calls.push([file, ...args].join(' '));
    return { code: codes[calls.length - 1] ?? 0, output: 'last line' };
  };
  return { calls, runner };
}

it('dry-runs the rpm unprivileged, then installs it through pkexec', async () => {
  const { calls, runner } = fake([0, 0]);
  await dryRunAndInstall('rpm', '/u/Atlas.rpm', runner);
  expect(calls).toEqual([
    'rpm -U --test --replacepkgs --oldpackage --nosignature /u/Atlas.rpm',
    'pkexec rpm -U --replacepkgs --oldpackage --nosignature /u/Atlas.rpm',
  ]);
});

it('simulates the deb with apt-get before installing it', async () => {
  const { calls, runner } = fake([0, 0]);
  await dryRunAndInstall('deb', '/u/Atlas.deb', runner);
  expect(calls[0]).toBe(
    'apt-get install --simulate --reinstall --allow-downgrades -y /u/Atlas.deb'
  );
  expect(calls[1]).toBe(
    'pkexec apt-get install --reinstall --allow-downgrades -y /u/Atlas.deb'
  );
});

it('never installs when the dry run fails', async () => {
  const { calls, runner } = fake([2]);
  await expect(dryRunAndInstall('rpm', '/u/A.rpm', runner)).rejects.toThrow(
    'Package dry run failed: last line'
  );
  expect(calls).toHaveLength(1);
});

it('reports a dismissed password prompt as cancelled, other errors as failures', async () => {
  await expect(
    dryRunAndInstall('rpm', '/u/A.rpm', fake([0, 126]).runner)
  ).rejects.toBeInstanceOf(InstallCancelled);
  await expect(
    dryRunAndInstall('rpm', '/u/A.rpm', fake([0, 1]).runner)
  ).rejects.toThrow('Install failed');
});

it('says what is missing when a program cannot be started', async () => {
  vi.stubEnv('PATH', '/nonexistent');
  await expect(dryRunAndInstall('rpm', '/u/A.rpm')).rejects.toThrow(
    'Package dry run failed: spawn rpm ENOENT'
  );
  vi.unstubAllEnvs();
});
