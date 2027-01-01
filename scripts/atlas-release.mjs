#!/usr/bin/env node
// Atlas Wiki release: one command, every artifact in <repo>/releases/.
//
//   npm run release                    desktop (deb + rpm) + Android APK + source tarball
//   npm run release -- --parallel      overlap Linux packaging with Android on larger hosts
//   npm run release -- --desktop-only  skip Android
//   npm run release -- --android-only  skip desktop
//   npm run release -- --skip-web      reuse the last renderer/electron build (packaging only)
//
// Works from the host or from the `ubuntu` distrobox. Each step runs where it is known to work:
//   host: electron web build + package, rpm (host rpmbuild 4.20 + patched spec), gradle (host SDK/JDK)
//   box:  packages + native module, deb (dpkg/fakeroot live in the box), Android web bundle + `cap sync`
// Google client id/secret and Android signing come from the git-ignored .env.local.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { downloadRpm, newestRelease } from '../tools/atlas/public-release.mjs';
import {
  lockRelease,
  releaseVersion,
  sha256,
  sourceOf,
  versionCode,
} from '../tools/atlas/release-checks.mjs';
import {
  checkSigning,
  collect,
  desktopStamp,
  findOne,
  prepareDependencies,
  promote,
  releaseOptions,
  signingCommand,
  verifyApk,
} from './atlas-release-setup.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST = path.join(ROOT, 'releases');
const OUT = path.join(ROOT, '.release-logs', 'candidate');
// Logs live beside releases/, so releases/ holds only the artifacts (flat).
const LOGS = path.join(ROOT, '.release-logs');
const ELECTRON = path.join(ROOT, 'packages/frontend/apps/electron');
const ANDROID = path.join(ROOT, 'packages/frontend/apps/android');
const BOX_NAME = 'ubuntu';
const hosted = process.env.ATLAS_RELEASE_CI === '1';
const IN_BOX = fs.existsSync('/run/.containerenv');
const { doDesktop, doAndroid, skipWeb, parallel } = releaseOptions();
const lock = lockRelease(ROOT);
const version = releaseVersion(ROOT);
const NAME = 'Atlas-Wiki';

// Node 22 through nvm on both sides (repo engines: >=22.12 <23). Corepack keeps its yarn cache
// under the real HOME and never prompts: the rpm step swaps HOME, and a fresh HOME made corepack
// ask "download yarn? [Y/n]" on a closed stdin, which killed the 2026-12-17 release.
const NODE = hosted
  ? 'export COREPACK_HOME="$RUNNER_TEMP/corepack" COREPACK_ENABLE_DOWNLOAD_PROMPT=0'
  : 'source ~/.nvm/nvm.sh >/dev/null && nvm use 22 >/dev/null && export COREPACK_HOME="${COREPACK_HOME:-$HOME/.cache/node/corepack}" COREPACK_ENABLE_DOWNLOAD_PROMPT=0';

function q(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

/** Run a bash script on the host or in the box, logged to .release-logs/<log>.log. */
async function run(where, log, script) {
  const logFile = path.join(LOGS, `${log}.log`);
  const body = `set -eo pipefail; cd ${q(ROOT)}; export CARGO_BUILD_JOBS=2 JAVA_TOOL_OPTIONS="-XX:ActiveProcessorCount=2" RAYON_NUM_THREADS=2 XZ_DEFAULTS=-T2 ZSTD_NBTHREADS=2 DPKG_DEB_THREADS_MAX=2; unset SKIP_WEB_BUILD SKIP_GENERATE_ASSETS; ${script}`;
  const wrapped = `nice -n 10 bash -c ${q(body)} > ${q(logFile)} 2>&1`;
  let cmd;
  let cmdArgs;
  if (hosted) {
    [cmd, cmdArgs] = ['bash', ['-c', wrapped]];
  } else if (where === 'host') {
    [cmd, cmdArgs] = IN_BOX
      ? ['distrobox-host-exec', ['bash', '-lc', wrapped]]
      : ['bash', ['-lc', wrapped]];
  } else {
    [cmd, cmdArgs] = IN_BOX
      ? ['bash', ['-lc', wrapped]]
      : ['distrobox', ['enter', BOX_NAME, '--', 'bash', '-lc', wrapped]];
  }
  const started = Date.now();
  console.log(`- ${log} (${where}) ...`);
  const status = await new Promise((resolve, reject) => {
    const child = spawn(cmd, cmdArgs, {
      stdio: ['inherit', 'inherit', 'inherit', lock],
    });
    child.once('error', reject);
    child.once('close', resolve);
  });
  const secs = Math.round((Date.now() - started) / 1000);
  if (status !== 0) {
    console.log(`FAILED after ${secs}s`);
    const tail = fs.existsSync(logFile)
      ? fs.readFileSync(logFile, 'utf8').split('\n').slice(-40).join('\n')
      : '(no log)';
    console.error(`\nLast lines of ${logFile}:\n${tail}`);
    throw new Error(`${log} failed`);
  }
  console.log(`- ${log} ok (${secs}s)`);
}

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

checkSigning(ROOT, doAndroid);

const previous = path.join(LOGS, 'previous');
if (!fs.existsSync(DEST) && fs.existsSync(previous))
  fs.renameSync(previous, DEST);
if (skipWeb) desktopStamp(ROOT, revision, false);
fs.rmSync(LOGS, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });
console.log(
  `${NAME} ${version} -> ${OUT}${IN_BOX ? '  (running in box)' : ''}`
);

/** What people have now. Only a full release can be published. */
const full = doDesktop && doAndroid;
const local = process.argv.slice(2).includes('--local');
const before = hosted || (full && !local) ? newestRelease(LOGS) : undefined;
if (before && versionCode(before.version) >= versionCode(version))
  throw new Error(
    `Atlas ${before.version} is public already. Raise the version first: node tools/atlas/version.mjs patch`
  );

const made = [];
if (doAndroid) await run('host', 'check-signing', signingCommand);
if (doDesktop)
  await run(
    'host',
    'check-screen',
    'command -v xvfb-run || { echo "The app is started on a hidden screen. Install xvfb-run first (Fedora: sudo dnf install xorg-x11-server-Xvfb)."; exit 1; }'
  );

if (!skipWeb || doAndroid) {
  // The packages, templates and Rust code may have changed. Only
  // the box has the tools for the native module (cmake, clang).
  await prepareDependencies(ROOT, () =>
    run(
      'box',
      'install',
      `${NODE} && yarn install --immutable && yarn affine init`
    )
  );
  await run(
    'box',
    'templates',
    `${NODE} && yarn workspace @affine/templates build`
  );
  if (doDesktop && !skipWeb) {
    // Use Cargo's dependency checks without napi's forced type generation.
    // The cross-platform JS loader and declarations are already tracked.
    await run(
      'box',
      'native',
      `${NODE} && cd packages/frontend/native && CARGO_TARGET_DIR=../../../target cargo build --locked --release --target x86_64-unknown-linux-gnu -p affine_native --lib && cp ../../../target/x86_64-unknown-linux-gnu/release/libaffine_native.so affine.linux-x64-gnu.node`
    );
  }
}

const tested = path.join(ROOT, 'node_modules/.cache/atlas-release-tests');
if (
  full &&
  !(fs.existsSync(tested) && fs.readFileSync(tested, 'utf8') === revision)
) {
  await run(
    'box',
    'tests',
    `${NODE} && VITEST_MAX_WORKERS=2 tools/atlas/all-tests.sh`
  );
  fs.mkdirSync(path.dirname(tested), { recursive: true });
  fs.writeFileSync(tested, revision);
}

if (doDesktop) {
  const make = path.join(ELECTRON, 'out/stable/make');
  fs.rmSync(make, { recursive: true, force: true });
  if (!skipWeb) {
    // Renderer + electron main/preload, then copy into resources/. Host: the box build lacked the
    // Google defines once (see atlas-affine START-HERE).
    await run(
      'host',
      'desktop-web',
      `${NODE} && BUILD_TYPE=stable yarn affine @affine/electron generate-assets`
    );
    desktopStamp(ROOT, revision, true);
  }
  await run(
    'host',
    'desktop-package',
    `${NODE} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 yarn affine @affine/electron package --platform linux --arch x64`
  );
  if (doAndroid && parallel) {
    for (const result of await Promise.allSettled([
      makeLinux(make),
      buildAndroid(),
    ]))
      if (result.status === 'rejected') throw result.reason;
  } else {
    await makeLinux(make);
    if (doAndroid) await buildAndroid();
  }
} else if (doAndroid) {
  await buildAndroid();
}

async function makeLinux(make) {
  // rpm: the patched spec copies from %{_topdir}/BUILD, which rpm 4.20 only uses with this macro.
  const rpmHome = path.join(ROOT, 'node_modules/.cache/atlas-rpmhome');
  fs.mkdirSync(rpmHome, { recursive: true });
  fs.writeFileSync(
    path.join(rpmHome, '.rpmmacros'),
    '%_builddir %{_topdir}/BUILD\n%_build_id_links none\n'
  );
  await run(
    'host',
    'desktop-rpm',
    `${NODE} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 HOME=${q(rpmHome)} yarn affine @affine/electron make --skip-package --platform linux --arch x64 --targets @electron-forge/maker-rpm`
  );
  await run(
    'box',
    'desktop-deb',
    `${NODE} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 yarn affine @affine/electron make --skip-package --platform linux --arch x64 --targets @electron-forge/maker-deb`
  );
  const rpm = findOne(path.join(make, 'rpm'), '.rpm');
  const deb = findOne(path.join(make, 'deb'), '.deb');
  if (!rpm || !deb) throw new Error('Missing Linux package');
  await run(
    'host',
    'verify-rpm',
    `test "$(rpm -qp --qf '%{NAME} %{VERSION} %{ARCH}' ${q(rpm)})" = 'atlas-wiki ${version} x86_64' &&
     files=$(rpm -qpl ${q(rpm)}) &&
     ! grep -q '^/usr/lib/[.]build-id/' <<< "$files"`
  );
  await run(
    'box',
    'verify-deb',
    `test "$(dpkg-deb --show --showformat='\${Package} \${Version} \${Architecture}' ${q(deb)})" = 'atlas-wiki ${version} amd64'`
  );
  // The real app, with the data of the version that people have now.
  const earlier = before ? [downloadRpm(before, LOGS)] : [];
  await run(
    'host',
    'app-check',
    `${NODE} && xvfb-run -a -s '-screen 0 1400x900x24' node tools/atlas/app-check/run.mjs ${[...earlier, rpm].map(q).join(' ')}`
  );
  made.push(
    collect(OUT, rpm, `${NAME}-${version}-1.x86_64.rpm`),
    collect(OUT, deb, `${NAME}_${version}_amd64.deb`)
  );
}

async function buildAndroid() {
  const apkDir = path.join(ANDROID, 'App/app/build/outputs/apk/stable/release');
  fs.rmSync(apkDir, { recursive: true, force: true });
  await run(
    'box',
    'android-web',
    `${NODE} && yarn affine @affine/android build`
  );
  await run(
    'box',
    'android-cap-sync',
    `${NODE} && cd ${q(ANDROID)} && npx cap sync android`
  );
  // Signed release for phones (arm64). Signing env is read by App/app/build.gradle.
  await run(
    'host',
    'android-gradle',
    [
      `set -a; source ${q(path.join(ROOT, '.env.local'))}; set +a`,
      `cd ${q(path.join(ANDROID, 'App'))}`,
      'export RUSTUP_TOOLCHAIN=stable',
      hosted
        ? 'export PATH=$HOME/.cargo/bin:$PATH'
        : 'export JAVA_HOME=$HOME/.gradle/jdks/jetbrains_s_r_o_-21-amd64-linux.2 ANDROID_HOME=$HOME/Android/Sdk PATH=$HOME/.cargo/bin:$PATH',
      `export AFFINE_ANDROID_NATIVE_TARGET=arm64 AFFINE_ANDROID_CARGO_PROFILE=release VERSION_NAME=v${version}`,
      './gradlew assembleStableRelease --max-workers=2 --no-daemon --build-cache --console=plain',
    ].join('; ')
  );
  const apk = findOne(apkDir, '.apk');
  if (!apk) throw new Error('Missing release APK');
  await run('host', 'verify-apk', verifyApk(q(apk), version));
  made.push(collect(OUT, apk, `${NAME}-${version}-android-arm64.apk`));
}

// Source tarball of the committed tree (no node_modules, no secrets: .env.local and .keys/ are ignored).
const srcName = sourceOf(version);
await run(
  'host',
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
made.sort();
const sums =
  made.map(f => `${sha256(path.join(OUT, f))}  ${f}`).join('\n') + '\n';
fs.writeFileSync(path.join(OUT, 'SHA256SUMS.txt'), sums);

promote(LOGS, DEST);
console.log(`\n${NAME} ${version} release ready in ${DEST}  (logs: ${LOGS})`);
for (const f of [...made, 'SHA256SUMS.txt']) {
  const mib = (fs.statSync(path.join(DEST, f)).size / 1048576).toFixed(1);
  console.log(`  - ${f} (${mib} MiB)`);
}
