import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { publicKey, sha256 } from '../tools/atlas/release-checks.mjs';

export function checkSigning(root, doAndroid) {
  const tracked = execFileSync(
    'git',
    [
      'ls-files',
      '--',
      '.keys',
      '**/.keys/**',
      '.env.local',
      '**/.env.local',
      '*.jks',
      '*.keystore',
      '*.p12',
      '*.pem',
    ],
    { cwd: root, encoding: 'utf8' }
  );
  if (tracked)
    throw new Error(
      'Remove tracked signing files before archiving: ' + tracked
    );
  const updateKey = path.resolve(
    root,
    '../release-secrets/atlas-affine/atlas-update.pem'
  );
  if (!createPublicKey(fs.readFileSync(updateKey)).equals(publicKey))
    throw new Error('Release key does not match the installed clients');
  if (doAndroid) {
    execFileSync(
      'bash',
      [
        '-ec',
        `
    source ./.env.local
    test -f "$ATLAS_ANDROID_KEYSTORE" && test -r "$ATLAS_ANDROID_KEYSTORE" || { echo "Missing Android keystore: $ATLAS_ANDROID_KEYSTORE" >&2; exit 1; }
    : "\${ATLAS_ANDROID_KEY_ALIAS:?}" "\${ATLAS_ANDROID_KEYSTORE_PASSWORD:?}" "\${ATLAS_ANDROID_KEY_PASSWORD:?}"
  `,
      ],
      { cwd: root, stdio: 'inherit' }
    );
  }

  return updateKey;
}

// The release requires a clean tree. Include Yarn's live install state so
// switching branches or reinstalling dependencies invalidates the stamp.
export async function prepareDependencies(root, install) {
  const stamp = path.join(root, 'node_modules/.cache/atlas-release-install');
  const inputs = execFileSync(
    'git',
    [
      'ls-files',
      '--stage',
      '--',
      'package.json',
      '**/package.json',
      'yarn.lock',
      '.yarnrc.yml',
      '.yarn',
      'tools/cli',
      'tools/utils',
      '**/tsconfig*.json',
      'tsconfig*.json',
      '.oxfmtrc.json',
      '.oxlintrc.json',
      '.prettierignore',
      'scripts/atlas-release*.mjs',
    ],
    { cwd: root }
  );
  function fingerprint() {
    const hash = createHash('sha256').update(inputs).update(process.version);
    for (const file of [
      'node_modules/.yarn-state.yml',
      '.yarn/install-state.gz',
    ]) {
      const absolute = path.join(root, file);
      if (!fs.existsSync(absolute)) return null;
      hash.update(fs.readFileSync(absolute));
    }
    return hash.digest('hex');
  }
  if (
    fs.existsSync(stamp) &&
    fs.readFileSync(stamp, 'utf8') === fingerprint()
  ) {
    console.log('Reusing Yarn dependencies and workspace configs');
    return;
  }
  await install();
  const key = fingerprint();
  if (key) {
    fs.mkdirSync(path.dirname(stamp), { recursive: true });
    fs.writeFileSync(stamp, key);
  }
}

export function desktopStamp(root, revision, record) {
  const stamp = path.join(root, 'node_modules/.cache/atlas-release-desktop');
  const hash = createHash('sha256').update(revision);
  for (const dir of ['dist', 'resources/web-static']) {
    const base = path.join(root, 'packages/frontend/apps/electron', dir);
    for (const file of fs
      .readdirSync(base, { recursive: true, encoding: 'utf8' })
      .sort()) {
      const absolute = path.join(base, file);
      if (fs.statSync(absolute).isFile())
        hash.update(file).update(sha256(absolute));
    }
  }
  hash.update(sha256(path.join(root, '.env.local')));
  hash.update(
    sha256(
      path.join(root, 'packages/frontend/native/affine.linux-x64-gnu.node')
    )
  );
  const digest = hash.digest('hex');
  if (record) {
    fs.mkdirSync(path.dirname(stamp), { recursive: true });
    fs.writeFileSync(stamp, digest);
  } else if (
    !fs.existsSync(stamp) ||
    fs.readFileSync(stamp, 'utf8') !== digest
  ) {
    throw new Error('Desktop assets changed. Run without --skip-web.');
  }
}

export function promote(logs, dest) {
  const previous = path.join(logs, 'previous');
  if (fs.existsSync(dest)) fs.renameSync(dest, previous);
  try {
    fs.renameSync(path.join(logs, 'candidate'), dest);
  } catch (error) {
    if (fs.existsSync(previous)) fs.renameSync(previous, dest);
    throw error;
  }
}

export const signingCommand = `set -a; source ./.env.local; set +a
  "$HOME/.gradle/jdks/jetbrains_s_r_o_-21-amd64-linux.2/bin/keytool" -certreq -file /dev/null -keystore "$ATLAS_ANDROID_KEYSTORE" -alias "$ATLAS_ANDROID_KEY_ALIAS" -storepass:env ATLAS_ANDROID_KEYSTORE_PASSWORD -keypass:env ATLAS_ANDROID_KEY_PASSWORD`;

export function findOne(dir, ext) {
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

export function collect(out, src, destName) {
  if (!src || !fs.existsSync(src)) {
    throw new Error(`Expected build output not found for ${destName}`);
  }
  const size = fs.statSync(src).size;
  if (!size || size > 1024 ** 3)
    throw new Error('Unsupported package size: ' + destName);
  fs.copyFileSync(src, path.join(out, destName));
  return destName;
}

export function verifyApk(file, version) {
  const code = version.split('.').reduce((n, v) => n * 1000 + Number(v), 0);
  return `set -a; source ./.env.local; set +a
    export JAVA_HOME="$HOME/.gradle/jdks/jetbrains_s_r_o_-21-amd64-linux.2"
    tools=$(ls -d "$HOME"/Android/Sdk/build-tools/* | sort -V | tail -1)
    expected=$("$JAVA_HOME/bin/keytool" -exportcert -keystore "$ATLAS_ANDROID_KEYSTORE" -alias "$ATLAS_ANDROID_KEY_ALIAS" -storepass:env ATLAS_ANDROID_KEYSTORE_PASSWORD | sha256sum | cut -d' ' -f1)
    "$tools/apksigner" verify --print-certs ${file} | grep -F "certificate SHA-256 digest: $expected"
    "$tools/aapt" dump badging ${file} | grep -F "package: name='com.tessera.atlas.app' versionCode='${code}' versionName='${version}'"`;
}

export function releaseOptions() {
  const args = new Set(process.argv.slice(2));
  const doDesktop = !args.has('--android-only');
  const doAndroid = !args.has('--desktop-only');
  const skipWeb = args.has('--skip-web');

  if (
    (!doDesktop && !doAndroid) ||
    (skipWeb && !doDesktop) ||
    [...args].some(
      a =>
        ![
          '--desktop-only',
          '--android-only',
          '--skip-web',
          '--parallel',
        ].includes(a)
    )
  )
    throw new Error('Invalid or incompatible release options');
  return { doDesktop, doAndroid, skipWeb, parallel: args.has('--parallel') };
}
