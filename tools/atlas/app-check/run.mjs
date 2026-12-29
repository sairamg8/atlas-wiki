#!/usr/bin/env node
// Starts real versions of the desktop app, one after the other, with the same data:
//
//   node tools/atlas/app-check/run.mjs <version> [<version> ...]
//
// A version is an .rpm or .deb package, or a folder with dist/ and resources/ of the
// desktop app. `old new old` goes forward and back again. Each one has to show every
// screen and everything written before, and a second device with the first version
// has to get what was added. The first problem ends it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { askedHosts, startApp, until } from './desktop.mjs';
import { startGoogle } from './google.mjs';
import * as person from './person.mjs';

/**
 * Google for the sync, GitHub for new versions of Atlas, and the place where
 * Chromium gets its spelling dictionaries. Nobody else.
 */
const HOSTS =
  /^(.+\.googleapis\.com|github\.com|redirector\.gvt1\.com|127\.0\.0\.1)$/;

const versions = process.argv.slice(2).map(path => resolve(path));
if (!versions.length) throw new Error('Name at least one version of the app');

const work = mkdtempSync(join(tmpdir(), 'atlas-check-'));
const google = await startGoogle();
let running;
let last;

/** The app out of its package. */
function unpack(path) {
  if (!/\.(rpm|deb)$/.test(path)) return path;
  const dir = join(work, 'unpacked', String(versions.indexOf(path)));
  const app = () =>
    readdirSync(dir, { recursive: true }).find(name =>
      name.endsWith('resources/app.asar')
    );
  try {
    return join(dir, app());
  } catch {
    // Not unpacked yet.
  }
  mkdirSync(dir, { recursive: true });
  const command = path.endsWith('.deb')
    ? 'dpkg-deb -x "$1" .'
    : 'rpm2cpio "$1" | cpio -idm --quiet';
  execFileSync('bash', ['-ec', `set -o pipefail; ${command}`, 'unpack', path], {
    cwd: dir,
  });
  return join(dir, app());
}

/** Starts a device, does something and closes the app like a person. */
async function use(device, build, fresh, doSomething) {
  const home = join(work, device);
  running = await startApp({ build: unpack(build), home, google, fresh });
  const { version } = running;
  await doSomething(running.page, version);
  if (running.errors.length)
    throw new Error('Errors in the app: ' + running.errors.join(' | '));
  if (!(await running.quit())) throw new Error('The app did not close');
  const strangers = [...askedHosts(running.netLog)].filter(
    host => !HOSTS.test(host)
  );
  if (strangers.length) throw new Error('The app asked ' + strangers);
  running = undefined;
  return version;
}

/** Waits until the device has exactly what the other one had. */
async function sameAsBefore(page) {
  let missing = [];
  let extra = [];
  await until(
    'the data',
    async () => {
      const now = await person.readAll(page);
      missing = last.filter(line => !now.includes(line));
      extra = now.filter(line => !last.includes(line));
      return !missing.length && !extra.length;
    },
    30_000
  ).catch(() => {
    throw new Error(
      `Not the same data.\nMissing:\n${missing.join('\n')}\nNew:\n${extra.join('\n')}`
    );
  });
}

async function step(name, doIt) {
  const start = Date.now();
  const version = await doIt();
  const seconds = Math.round((Date.now() - start) / 1000);
  console.log(`ok ${name} (Atlas ${version}, ${seconds} s)`);
}

try {
  for (const [index, build] of versions.entries()) {
    const n = index + 1;
    await step(`${n}: data and screens`, () =>
      use('first', build, index === 0, async (page, version) => {
        if (index === 0) {
          await person.signIn(page);
          await person.createWorkspace(page, 'Work');
          await person.writeDoc(page, 'Letter', 'Dear friend');
          await person.addTheRest(page);
        } else {
          await person.ready(page);
          await sameAsBefore(page);
        }
        await person.writeDoc(page, 'Doc ' + n, 'Written in step ' + n);
        await person.addTodo(page, 'Todo ' + n);
        await person.addHabit(page, 'Habit ' + n);
        await person.lookAtScreens(page, {
          email: google.email,
          version,
          todo: 'Todo 1',
          habit: 'Habit ' + n,
        });
        last = await person.readAll(page);
        // The todos have a sync of their own, so ask the docs and watch Drive.
        await page.evaluate(() =>
          service('WorkspaceService').workspace.engine.doc.waitForSynced()
        );
        await until(
          'everything in Google Drive',
          () => Date.now() - google.drive.changedAt > 3000
        );
      })
    );
    await step(`${n}: the other device has it too`, () =>
      use('second', versions[0], index === 0, async page => {
        if (index === 0) await person.signIn(page);
        await person.ready(page);
        await sameAsBefore(page);
      })
    );
  }
  console.log(`All ${last.length} things are there. No errors.`);
} catch (error) {
  await running?.page
    .screenshot({ path: 'app-check-failed.png' })
    .catch(() => {});
  await running?.quit();
  console.error('FAILED', error.message);
  process.exitCode = 1;
} finally {
  google.close();
  rmSync(work, { recursive: true, force: true });
}
