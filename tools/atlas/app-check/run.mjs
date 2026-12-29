#!/usr/bin/env node
// Starts real builds of the desktop app, one after the other, with the same data:
//
//   yarn release:check <build> [<build> ...]
//
// A build is a folder with dist/ and resources/ of the desktop app. With an older
// build before and after the new one, this goes forward and back again. Each one
// has to show every screen and everything written before, and a second device with
// the first build has to get what was added. The first problem ends it.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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

const builds = process.argv.slice(2).map(path => resolve(path));
if (!builds.length) throw new Error('Name at least one build');
const versionOf = build =>
  JSON.parse(readFileSync(join(build, 'package.json'), 'utf8')).version;

const homes = mkdtempSync(join(tmpdir(), 'atlas-check-'));
const google = await startGoogle();
let running;
let last;

/** Starts a device, does something and closes the app like a person. */
async function use(name, build, fresh, work) {
  const home = join(homes, name);
  running = await startApp({ build, home, google, fresh });
  await work(running.page);
  if (running.errors.length)
    throw new Error('Errors in the app: ' + running.errors.join(' | '));
  if (!(await running.quit())) throw new Error('The app did not close');
  const strangers = [...askedHosts(running.netLog)].filter(
    host => !HOSTS.test(host)
  );
  if (strangers.length) throw new Error('The app asked ' + strangers);
  running = undefined;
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

async function step(name, work) {
  const start = Date.now();
  await work();
  console.log(`ok ${name} (${Math.round((Date.now() - start) / 1000)} s)`);
}

try {
  for (const [index, build] of builds.entries()) {
    const version = versionOf(build);
    const mark = `${index + 1} in ${version}`;
    await step(`${mark}: data and screens`, () =>
      use('first', build, index === 0, async page => {
        if (index === 0) {
          await person.signIn(page);
          await person.createWorkspace(page, 'Work');
          await person.writeDoc(page, 'Letter', 'Dear friend');
          await person.addTheRest(page);
        } else {
          await person.ready(page);
          await sameAsBefore(page);
        }
        await person.writeDoc(page, 'Doc ' + mark, 'Written ' + mark);
        await person.addTodo(page, 'Todo ' + mark);
        await person.addHabit(page, 'Habit ' + mark);
        await person.lookAtScreens(page, {
          email: google.email,
          version,
          todo: 'Todo 1 in ' + versionOf(builds[0]),
          habit: 'Habit ' + mark,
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
    await step(`${mark}: the other device has it too`, () =>
      use('second', builds[0], index === 0, async page => {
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
  rmSync(homes, { recursive: true, force: true });
}
