import path from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';

import { relaunch } from '../../src/main/relaunch';

const { app, isLinux, spawn } = vi.hoisted(() => ({
  app: { relaunch: vi.fn() },
  isLinux: vi.fn(() => true),
  spawn: vi.fn((_shell: string, _args: string[]) => ({ unref: () => {} })),
}));
vi.mock('electron', () => ({ app }));
vi.mock('node:child_process', () => ({ spawn }));
vi.mock('../../src/shared/utils', () => ({ isLinux }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

/** The program that starts after this process, and its arguments. */
const started = () => {
  relaunch();
  const [, , pid, ...program] = spawn.mock.lastCall![1];
  expect(pid).toBe(`${process.pid}`);
  return program;
};
const args = process.argv.slice(1);

it('starts the installed app again', () => {
  vi.stubEnv('APPIMAGE', undefined);
  expect(started()).toEqual([process.execPath, ...args]);
  expect(app.relaunch).not.toHaveBeenCalled();
});

it('starts the AppImage again, not the program in its closed folder', () => {
  vi.stubEnv('APPIMAGE', '/home/me/Atlas Wiki.AppImage');
  vi.stubEnv('APPDIR', path.dirname(process.execPath));
  expect(started()).toEqual(['/home/me/Atlas Wiki.AppImage', ...args]);
});

it('does not start the AppImage of another program', () => {
  vi.stubEnv('APPIMAGE', '/home/me/Editor.AppImage');
  vi.stubEnv('APPDIR', '/tmp/.mount_Editor');
  expect(started()).toEqual([process.execPath, ...args]);
});

it('leaves it to Electron on Windows', () => {
  isLinux.mockReturnValueOnce(false);
  relaunch();
  expect(app.relaunch).toHaveBeenCalledOnce();
  expect(spawn).not.toHaveBeenCalled();
});
