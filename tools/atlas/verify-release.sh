#!/usr/bin/env bash
# The release must take packages, generated files and the native module from the
# commit it builds, and stop when one of them fails. Runs the real release
# script in a throwaway repository with stubbed tools.
set -euo pipefail
repo=$(git rev-parse --show-toplevel)
fixture=$(mktemp -d)
trap 'cd "$repo"; rm -rf -- "$fixture"' EXIT
export CALLS="$fixture/calls" HOME="$fixture/home"
mkdir -p "$fixture/bin" "$HOME/.nvm" "$fixture/repo"
printf 'export PATH="%s/bin:$PATH"\n' "$fixture" > "$HOME/.bash_profile"
# The login shells of the release script find the stubs through `nvm use`.
echo "nvm() { PATH='$fixture/bin':\$PATH; }" > "$HOME/.nvm/nvm.sh"
cat > "$fixture/bin/yarn" <<'STUB'
#!/bin/sh
echo "$*" >> "$CALLS"
[ "$*" != "$FAIL" ] || exit 1
base=packages/frontend/apps/electron
case "$*" in
  *generate-assets)
    mkdir -p "$base/dist" "$base/resources/web-static"
    echo main > "$base/dist/main.js"
    echo web > "$base/resources/web-static/index.html" ;;
  *maker-rpm|*maker-deb)
    args="$*"; kind=${args##*-}
    mkdir -p "$base/out/stable/make/$kind"
    echo package > "$base/out/stable/make/$kind/atlas.$kind" ;;
esac
STUB
cat > "$fixture/bin/cargo" <<'STUB'
#!/bin/sh
echo "$*" >> "$CALLS"
[ "$*" != "$FAIL" ] || exit 1
dir="$CARGO_TARGET_DIR/x86_64-unknown-linux-gnu/release"
mkdir -p "$dir"
echo native > "$dir/libaffine_native.so"
STUB
printf '#!/bin/sh\nexit 0\n' > "$fixture/bin/npx"
printf '#!/bin/sh\nexit 0\n' > "$fixture/bin/mksquashfs"
printf '#!/bin/sh\nshift 3\nexec "$@"\n' > "$fixture/bin/xvfb-run"
version='$(node -p "require(\"./package.json\").version")'
printf '#!/bin/sh\necho atlas-wiki %s x86_64\n' "$version" > "$fixture/bin/rpm"
printf '#!/bin/sh\necho atlas-wiki %s amd64\n' "$version" > "$fixture/bin/dpkg-deb"
# Host and box steps both run right here.
printf '#!/bin/sh\nexec "$@"\n' > "$fixture/bin/distrobox-host-exec"
printf '#!/bin/sh\nshift 3\nexec "$@"\n' > "$fixture/bin/distrobox"
# The public releases, in a folder. Nobody else is asked.
cat > "$fixture/bin/curl" <<'STUB'
#!/bin/sh
while [ $# -gt 1 ]; do [ "$1" != -o ] || out=$2; shift; done
test -d "$(dirname "$out")" || exit 23
file="$CALLS.public/${1#https://github.com/sairamg8/atlas-wiki/releases/}"
if [ -e "$file" ]; then cp "$file" "$out"; printf 200; else printf 404; fi
STUB
chmod +x "$fixture"/bin/*
export PATH="$fixture/bin:$PATH"

cd "$fixture/repo"
git init -qb atlas
git config user.name "Atlas test"
git config user.email "test@localhost"
android=packages/frontend/apps/android
electron=packages/frontend/apps/electron
keys="$fixture/release-secrets/atlas-affine"
jdk="$HOME/.gradle/jdks/jetbrains_s_r_o_-21-amd64-linux.2/bin"
sdk="$HOME/Android/Sdk/build-tools/36"
mkdir -p scripts tools "$electron" "$android/App" packages/frontend/native "$keys" "$jdk" "$sdk"
cp "$repo"/scripts/atlas-release*.mjs scripts/
cp -R "$repo/tools/atlas" tools/
# The tests, the packages for every distribution (see verify-linux-packages.sh)
# and the start of the real app only say that they ran.
cat > tools/atlas/all-tests.sh <<'STUB'
#!/bin/sh
echo tests >> "$CALLS"
[ "$FAIL" != tests ]
STUB
cat > tools/atlas/linux-packages.sh <<'STUB'
#!/bin/sh
echo "portable $(basename "$1") $2" >> "$CALLS"
[ "$FAIL" != portable ] || exit 1
echo appimage > "$3/Atlas-Wiki-$2-linux-x64.AppImage"
echo archive > "$3/Atlas-Wiki-$2-linux-x64.tar.gz"
STUB
cat > tools/atlas/app-check/run.mjs <<'STUB'
import fs from 'node:fs';
import path from 'node:path';
const packages = process.argv.slice(2).map(file => path.basename(file));
fs.appendFileSync(process.env.CALLS, `app ${packages.join(' ')}\n`);
if (process.env.FAIL === 'app') process.exit(1);
STUB
for file in package.json "$electron/package.json" "$android/package.json"; do
  echo '{"version":"1.0.0"}' > "$file"
done
# Generate disposable signing material outside the throwaway checkout.
keytool -genkeypair -keyalg RSA -alias fixture -dname CN=fixture -keystore "$keys/test.jks" \
  -storepass fixture -keypass fixture
ln -s "$(command -v keytool)" "$jdk/keytool"
cat > .env.local <<ENV
ATLAS_ANDROID_KEYSTORE=$keys/test.jks
ATLAS_ANDROID_KEYSTORE_PASSWORD=fixture
ATLAS_ANDROID_KEY_ALIAS=fixture
ATLAS_ANDROID_KEY_PASSWORD=fixture
ENV
cert=$(keytool -exportcert -alias fixture -keystore "$keys/test.jks" -storepass fixture | sha256sum | cut -d' ' -f1)
echo '#!/bin/sh' > "$sdk/apksigner"
echo "echo 'V2 Signer: certificate SHA-256 digest: $cert'" >> "$sdk/apksigner"
cat > "$sdk/aapt" <<'STUB'
#!/bin/sh
node -p '
  const { version } = require("./package.json"), [a, b, c] = version.split(".");
  `package: name=\u0027com.tessera.atlas.app\u0027 versionCode=\u0027${a * 1e6 + b * 1000 + +c}\u0027 versionName=\u0027${version}\u0027`'
STUB
cat > "$android/App/gradlew" <<'STUB'
#!/bin/sh
set -e
dir=app/build/outputs/apk/stable/release
mkdir -p "$dir"
echo apk > "$dir/app.apk"
STUB
chmod +x "$sdk"/* "$android/App/gradlew"
printf '%s\n' .atlas-sync/ .env.local .release-logs/ releases/ target/ node_modules/ '*.node' dist/ web-static/ out/ build/ > .gitignore
git add -- .gitignore scripts tools package.json "$electron/package.json" "$android/package.json" "$android/App/gradlew"
mkdir -p docs/atlas/release-notes
echo 'First release notes' > docs/atlas/release-notes/1.0.0.md
git add -- docs/atlas/release-notes/1.0.0.md
git commit -qm base

fresh='install --immutable
affine init
workspace @affine/templates build'
native='build --locked --release --target x86_64-unknown-linux-gnu -p affine_native --lib'
web='affine @affine/electron generate-assets'
# Every step up to the one that fails, and none after it.
expect() {
  local fail=$1 calls=$2
  shift 2
  : > "$CALLS"
  if FAIL=$fail node scripts/atlas-release.mjs "$@"; then exit 1; fi
  diff <(echo "$calls") "$CALLS"
  test ! -d releases
}
expect 'install --immutable' 'install --immutable'
expect "$native" "$fresh"$'\n'"$native"
expect "$web" "$fresh"$'\n'"$native"$'\n'"$web" --desktop-only
# Gradle builds the native code of the Android app itself.
expect 'affine @affine/android build' "$fresh"$'\naffine @affine/android build' --android-only
reject() {
  if "$@"; then echo "Unexpected success: $*" >&2; exit 1; fi
}
build=(node scripts/atlas-release.mjs)
publish=(node tools/atlas/publish-release.mjs --dry)
reject "${build[@]}" --desktop-only --android-only
if flock . "${build[@]}" --desktop-only > "$fixture/locked" 2>&1; then exit 1; fi
grep -Fq 'Another release or publication is running' "$fixture/locked"
reject "${build[@]}" --desktop-only --skip-web
mv "$keys/test.jks" "$keys/moved.jks"
reject "${build[@]}"
mv "$keys/moved.jks" "$keys/test.jks"
sed -i 's/KEYSTORE_PASSWORD=fixture/KEYSTORE_PASSWORD=incorrect/' .env.local
reject "${build[@]}"
grep -Fq 'keytool error' .release-logs/check-signing.log
sed -i 's/KEYSTORE_PASSWORD=incorrect/KEYSTORE_PASSWORD=fixture/' .env.local
"${build[@]}" --desktop-only
reject "${publish[@]}"
"${build[@]}" --skip-web
(cd releases && sha256sum -c SHA256SUMS.txt)
add_windows() {
  (cd releases
   file="Atlas-Wiki-$1-windows-x64.exe"
   echo installer > "$file"
   sha256sum "$file" >> SHA256SUMS.txt)
}
reject "${publish[@]}"
add_windows 1.0.0
# The publish job starts on a fresh runner without build logs.
mv .release-logs "$fixture/build-logs"
"${publish[@]}"
cp releases/Atlas-Wiki-1.0.0-source.tar.gz "$fixture/source"
echo changed >> releases/Atlas-Wiki-1.0.0-source.tar.gz
reject "${publish[@]}"
cp "$fixture/source" releases/Atlas-Wiki-1.0.0-source.tar.gz
echo changed >> "$electron/dist/main.js"
reject "${build[@]}" --skip-web
reject env FAIL="$native" "${build[@]}"
"${publish[@]}"
echo corrupt >> releases/Atlas-Wiki-1.0.0-android-arm64.apk
reject "${publish[@]}"
"${build[@]}" --parallel
add_windows 1.0.0
"${publish[@]}"
# Exercise draft recovery without GitHub. Only the stub is named gh.
cat > "$fixture/bin/gh" <<'STUB'
#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const [cmd, sub, tag, ...args] = process.argv.slice(2);
const state = process.env.CALLS + '.draft';
if (cmd === '--version') process.exit(0);
if (sub === 'create') {
  const notes = args[args.indexOf('--notes') + 1];
  if (!notes.startsWith('First release notes') || !notes.includes('Atlas-Wiki-1.0.0-source.tar.gz')) process.exit(4);
  fs.writeFileSync(state, JSON.stringify({databaseId:1,isDraft:true,tagName:tag,assets:[]}), {flag:'wx'});
  process.exit(0);
}
const draft = JSON.parse(fs.readFileSync(state));
if (cmd === 'api') console.log(JSON.stringify(draft.assets));
else if (sub === 'view') console.log(JSON.stringify(draft));
else if (sub === 'upload') {
  for (const file of args.slice(0, args.indexOf('--repo'))) {
    const name = path.basename(file);
    if (draft.assets.some(a => a.name === name)) process.exit(2);
    draft.assets.push({name, state:'uploaded', digest:'sha256:' + createHash('sha256').update(fs.readFileSync(file)).digest('hex')});
    fs.writeFileSync(state, JSON.stringify(draft));
    if (process.env.INTERRUPT) process.exit(1);
  }
} else if (sub === 'edit' && draft.assets.length === 8) fs.writeFileSync(state + '.ready', 'ok');
else process.exit(3);
STUB
chmod +x "$fixture/bin/gh"
test "$(command -v gh)" = "$fixture/bin/gh"
reject env INTERRUPT=1 node tools/atlas/publish-release.mjs
test ! -e "$CALLS.draft.ready"
node tools/atlas/publish-release.mjs
test -e "$CALLS.draft.ready"

# The next version: checked with the data of the public one, or not made at all.
public="$CALLS.public"
mkdir -p "$public/latest/download" "$public/download/v1.0.0"
cp releases/* "$public/download/v1.0.0"
cp releases/SHA256SUMS.txt "$public/latest/download"
first=$(git rev-parse HEAD)
cp -R releases "$fixture/first"
reject "${build[@]}" > "$fixture/public" 2>&1
grep -Fq 'Atlas 1.0.0 is public already' "$fixture/public"
"${build[@]}" --local
reject "${publish[@]}"
add_windows 1.0.0
cp -R releases/. "$fixture/first/"
echo new > feature.txt
echo 'Second release notes' > docs/atlas/release-notes/1.1.0.md
git add -- feature.txt docs/atlas/release-notes/1.1.0.md
node tools/atlas/version.mjs 1.1.0
git commit -qam next
earlier=Atlas-Wiki-1.0.0-1.x86_64.rpm
for step in tests portable app; do
  : > "$CALLS"
  reject env FAIL=$step "${build[@]}"
  test "$(tail -1 "$CALLS" | cut -d' ' -f1)" = $step
  diff -r "$fixture/first" releases
done
"${build[@]}"
grep -Fxq "app $earlier atlas.rpm" "$CALLS"
grep -Fxq 'portable AtlasWiki-linux-x64 1.1.0' "$CALLS"
add_windows 1.1.0
"${publish[@]}" > "$fixture/plan"
grep -Fq 'Second release notes' "$fixture/plan"
echo changed >> "$public/download/v1.0.0/$earlier"
reject "${build[@]}"
sed -i "s/Atlas-Wiki-1.0.0-1/Atlas-Wiki-1.2.0-1/" "$public/latest/download/SHA256SUMS.txt"
reject "${publish[@]}"
rm -r "$public"

git checkout -q "$first"
rm -r releases
cp -R "$fixture/first" releases

# The answer of GitHub to the last step was lost, so the same release runs again.
node -e 'const fs=require("fs"), f=process.env.CALLS+".draft", d=JSON.parse(fs.readFileSync(f)); d.isDraft=false; fs.writeFileSync(f, JSON.stringify(d))'
node tools/atlas/publish-release.mjs
# A published release that lacks a file is never touched.
node -e 'const fs=require("fs"), f=process.env.CALLS+".draft", d=JSON.parse(fs.readFileSync(f)); d.assets.pop(); fs.writeFileSync(f, JSON.stringify(d))'
reject node tools/atlas/publish-release.mjs
# Checksums that do not name every package.
sed -i '/\.deb$/d' releases/SHA256SUMS.txt
reject "${publish[@]}"
echo 'All release checks passed'
