import { execFile } from 'node:child_process';

// Installs a verified Linux package with no in-app button: first a dry run
// that needs no privileges, then the real install behind the system's polkit
// password prompt, then a restart into the new version.

export type PackageFormat = 'rpm' | 'deb';
export type Runner = (
  file: string,
  args: string[]
) => Promise<{ code: number; output: string }>;

const run: Runner = (file, args) =>
  new Promise(resolve => {
    execFile(
      file,
      args,
      {
        // The password prompt may stay open until the user is back.
        timeout: file === 'pkexec' ? 0 : 10 * 60 * 1000,
        maxBuffer: 4 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        const code =
          error && typeof error.code === 'number' ? error.code : error ? 1 : 0;
        const output = (stdout + stderr).trim();
        // Without output it did not start: say which program is missing.
        resolve({ code, output: output || error?.message || '' });
      }
    );
  });

/** Commands for the dry run and the install of one package file. */
export function installCommands(format: PackageFormat, path: string) {
  // The RPM carries no GPG signature, which Fedora's rpm refuses by default
  // ("does not verify: no signature"). Its authenticity is already proven by
  // the signed latest.json and the SHA-256 check in atlas-update.ts. That file
  // also decides which version it is; both tools refuse an older one by default.
  return format === 'rpm'
    ? {
        dryRun: [
          'rpm',
          [
            '-U',
            '--test',
            '--replacepkgs',
            '--oldpackage',
            '--nosignature',
            path,
          ],
        ] as const,
        install: [
          'pkexec',
          ['rpm', '-U', '--replacepkgs', '--oldpackage', '--nosignature', path],
        ] as const,
      }
    : {
        dryRun: [
          'apt-get',
          [
            'install',
            '--simulate',
            '--reinstall',
            '--allow-downgrades',
            '-y',
            path,
          ],
        ] as const,
        install: [
          'pkexec',
          [
            'apt-get',
            'install',
            '--reinstall',
            '--allow-downgrades',
            '-y',
            path,
          ],
        ] as const,
      };
}

// pkexec exit codes: 126 = the user dismissed the password prompt,
// 127 = not authorized.
export class InstallCancelled extends Error {}

export async function dryRunAndInstall(
  format: PackageFormat,
  path: string,
  runner: Runner = run
) {
  const { dryRun, install } = installCommands(format, path);
  const test = await runner(dryRun[0], [...dryRun[1]]);
  if (test.code !== 0)
    throw new Error(
      'Package dry run failed: ' + (test.output.split('\n').at(-1) || test.code)
    );
  const result = await runner(install[0], [...install[1]]);
  if (result.code === 126 || result.code === 127)
    throw new InstallCancelled('Installation was not authorized');
  if (result.code !== 0)
    throw new Error(
      'Install failed: ' + (result.output.split('\n').at(-1) || result.code)
    );
  return { dryRun: test.output };
}
