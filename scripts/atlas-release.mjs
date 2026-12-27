#!/usr/bin/env node
// Atlas Wiki (AFFiNE fork + Todos) release: one command, every artifact in <repo>/releases/.
//
//   npm run release                    desktop (deb + rpm) + Android APK + source tarball
//   npm run release -- --desktop-only  skip Android
//   npm run release -- --android-only  skip desktop
//   npm run release -- --skip-web      reuse the last renderer/electron build (packaging only)
//
// Works from the host or from the `ubuntu` distrobox. Each step runs where it is known to work:
//   host: electron web build + package, rpm (host rpmbuild 4.20 + patched spec), gradle (host SDK/JDK)
//   box:  packages + native module, deb (dpkg/fakeroot live in the box), Android web bundle + `cap sync`
// Google client id/secret and Android signing come from the git-ignored .env.local.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { writeReleaseFeed } from '../tools/atlas/feed.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST = path.join(ROOT, 'releases');
const OUT = path.join(ROOT, '.release-logs', 'candidate');
// Logs live beside releases/, so releases/ holds only the artifacts (flat).
const LOGS = path.join(ROOT, '.release-logs');
const ELECTRON = path.join(ROOT, 'packages/frontend/apps/electron');
const ANDROID = path.join(ROOT, 'packages/frontend/apps/android');
const BOX_NAME = 'ubuntu';
const IN_BOX = fs.existsSync('/run/.containerenv');
const args = new Set(process.argv.slice(2));
const doDesktop = !args.has('--android-only');
const doAndroid = !args.has('--desktop-only');
const skipWeb = args.has('--skip-web');

const version = JSON.parse(
  fs.readFileSync(path.join(ELECTRON, 'package.json'), 'utf8')
).version;
const NAME = 'Atlas-Wiki';

// Node 22 through nvm on both sides (repo engines: >=22.12 <23). Corepack keeps its yarn cache
// under the real HOME and never prompts: the rpm step swaps HOME, and a fresh HOME made corepack
// ask "download yarn? [Y/n]" on a closed stdin, which killed the 2026-12-17 release.
const NODE =
  'source ~/.nvm/nvm.sh >/dev/null && nvm use 22 >/dev/null && export COREPACK_HOME="${COREPACK_HOME:-$HOME/.cache/node/corepack}" COREPACK_ENABLE_DOWNLOAD_PROMPT=0';

function q(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

/** Run a bash script on the host or in the box, tee'd to .release-logs/<log>.log. */
function run(where, log, script) {
  const logFile = path.join(LOGS, `${log}.log`);
  const body = `set -eo pipefail; cd ${q(ROOT)}; ${script}`;
  const wrapped = `( ${body} ) > ${q(logFile)} 2>&1`;
  let cmd;
  let cmdArgs;
  if (where === 'host') {
    [cmd, cmdArgs] = IN_BOX
      ? ['distrobox-host-exec', ['bash', '-lc', wrapped]]
      : ['bash', ['-lc', wrapped]];
  } else {
    [cmd, cmdArgs] = IN_BOX
      ? ['bash', ['-lc', wrapped]]
      : ['distrobox', ['enter', BOX_NAME, '--', 'bash', '-lc', wrapped]];
  }
  const started = Date.now();
  process.stdout.write(`- ${log} (${where}) ... `);
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit' });
  const secs = Math.round((Date.now() - started) / 1000);
  if (res.status !== 0) {
    console.log(`FAILED after ${secs}s`);
    const tail = fs.existsSync(logFile)
      ? fs.readFileSync(logFile, 'utf8').split('\n').slice(-40).join('\n')
      : '(no log)';
    console.error(`\nLast lines of ${logFile}:\n${tail}`);
    process.exit(1);
  }
  console.log(`ok (${secs}s)`);
}

function findOne(dir, ext) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findOne(p, ext);
      if (hit) return hit;
    } else if (entry.name.endsWith(ext)) {
      return p;
    }
  }
  return null;
}

function collect(src, destName) {
  if (!src || !fs.existsSync(src)) {
    console.error(`Expected build output not found for ${destName}`);
    process.exit(1);
  }
  fs.copyFileSync(src, path.join(OUT, destName));
  return destName;
}

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

// ---------------------------------------------------------------------------------------------
if (!fs.existsSync(path.join(ROOT, '.env.local'))) {
  console.error(
    'Missing .env.local (Google client + Android signing). Cannot release.'
  );
  process.exit(1);
}

// Build from exactly the commit that will be archived. Preserve the last
// successful packages until the next set has passed signing and checks.
if (
  execFileSync('git', ['status', '--porcelain'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim()
) {
  throw new Error('Commit workspace changes before making a release.');
}
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: ROOT,
  encoding: 'utf8',
}).trim();

fs.rmSync(LOGS, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });
console.log(
  `${NAME} ${version} -> ${OUT}${IN_BOX ? '  (running in box)' : ''}`
);

const made = [];

if (!skipWeb) {
  // An AFFiNE update can bring other packages, templates and Rust code. Only
  // the box has the tools for the native module (cmake, clang).
  run(
    'box',
    'install',
    `${NODE} && yarn install --immutable && yarn affine init && yarn workspace @affine/templates build`
  );
  if (doDesktop) {
    // Keep the committed index.js and index.d.ts: a Linux build would drop the
    // classes that exist only on macOS, and change tracked files.
    run(
      'box',
      'native',
      `${NODE} && yarn workspace @affine/native build --no-js --dts ../../../.release-logs/native.d.ts`
    );
  }
}

if (doDesktop) {
  const make = path.join(ELECTRON, 'out/stable/make');
  fs.rmSync(make, { recursive: true, force: true });
  if (!skipWeb) {
    // Renderer + electron main/preload, then copy into resources/. Host: the box build lacked the
    // Google defines once (see atlas-affine START-HERE).
    run(
      'host',
      'desktop-web',
      `${NODE} && BUILD_TYPE=stable yarn affine @affine/electron generate-assets`
    );
  }
  run(
    'host',
    'desktop-package',
    `${NODE} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 yarn affine @affine/electron package --platform linux --arch x64`
  );
  // rpm: the patched spec copies from %{_topdir}/BUILD, which rpm 4.20 only uses with this macro.
  const rpmHome = path.join(ROOT, 'node_modules/.cache/atlas-rpmhome');
  fs.mkdirSync(rpmHome, { recursive: true });
  fs.writeFileSync(
    path.join(rpmHome, '.rpmmacros'),
    '%_builddir %{_topdir}/BUILD\n'
  );
  run(
    'host',
    'desktop-rpm',
    `${NODE} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 HOME=${q(rpmHome)} yarn affine @affine/electron make --skip-package --platform linux --arch x64 --targets @electron-forge/maker-rpm`
  );
  run(
    'box',
    'desktop-deb',
    `${NODE} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 yarn affine @affine/electron make --skip-package --platform linux --arch x64 --targets @electron-forge/maker-deb`
  );
  made.push(
    collect(
      findOne(path.join(make, 'rpm'), '.rpm'),
      `${NAME}-${version}-1.x86_64.rpm`
    )
  );
  made.push(
    collect(
      findOne(path.join(make, 'deb'), '.deb'),
      `${NAME}_${version}_amd64.deb`
    )
  );
}

if (doAndroid) {
  const apkDir = path.join(ANDROID, 'App/app/build/outputs/apk/stable/release');
  fs.rmSync(apkDir, { recursive: true, force: true });
  run('box', 'android-web', `${NODE} && yarn affine @affine/android build`);
  run(
    'box',
    'android-cap-sync',
    `${NODE} && cd ${q(ANDROID)} && npx cap sync android`
  );
  // Signed release for phones (arm64). Signing env is read by App/app/build.gradle.
  run(
    'host',
    'android-gradle',
    [
      `set -a; source ${q(path.join(ROOT, '.env.local'))}; set +a`,
      `cd ${q(path.join(ANDROID, 'App'))}`,
      'export RUSTUP_TOOLCHAIN=stable',
      'export JAVA_HOME=$HOME/.gradle/jdks/jetbrains_s_r_o_-21-amd64-linux.2',
      'export ANDROID_HOME=$HOME/Android/Sdk PATH=$HOME/.cargo/bin:$PATH',
      `export AFFINE_ANDROID_NATIVE_TARGET=arm64 AFFINE_ANDROID_CARGO_PROFILE=release VERSION_NAME=v${version}`,
      './gradlew assembleStableRelease --console=plain',
    ].join('; ')
  );
  made.push(
    collect(findOne(apkDir, '.apk'), `${NAME}-${version}-android-arm64.apk`)
  );
}

// Source tarball of the committed tree (no node_modules, no secrets: .env.local and .keys/ are ignored).
const srcName = `${NAME}-${version}-source.tar.gz`;
run(
  'box',
  'source',
  `git archive --format=tar.gz --prefix=${NAME}-${version}/ -o ${q(path.join(OUT, srcName))} ${q(revision)}`
);
made.push(srcName);

if (
  execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim() !== revision ||
  execFileSync('git', ['status', '--porcelain'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim()
)
  throw new Error('Source changed during build');
writeReleaseFeed(OUT, version, made);
made.push('latest.json');
const sums =
  made.map(f => `${sha256(path.join(OUT, f))}  ${f}`).join('\n') + '\n';
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), sums);

if (fs.existsSync(DEST)) fs.renameSync(DEST, path.join(LOGS, 'previous'));
fs.renameSync(OUT, DEST);
console.log(`\n${NAME} ${version} release ready in ${DEST}  (logs: ${LOGS})`);
for (const f of [...made, 'SHA256SUMS.txt']) {
  const mib = (fs.statSync(path.join(DEST, f)).size / 1048576).toFixed(1);
  console.log(`  - ${f} (${mib} MiB)`);
}
