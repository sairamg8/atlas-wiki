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
printf '#!/bin/sh\necho atlas-wiki 1.0.0 x86_64\n' > "$fixture/bin/rpm"
printf '#!/bin/sh\necho atlas-wiki 1.0.0 amd64\n' > "$fixture/bin/dpkg-deb"
# Host and box steps both run right here.
printf '#!/bin/sh\nexec "$@"\n' > "$fixture/bin/distrobox-host-exec"
printf '#!/bin/sh\nshift 3\nexec "$@"\n' > "$fixture/bin/distrobox"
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
for file in package.json "$electron/package.json" "$android/package.json"; do
  echo '{"version":"1.0.0"}' > "$file"
done
# Generate disposable signing material outside the throwaway checkout.
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$keys/atlas-update.pem"
openssl pkey -in "$keys/atlas-update.pem" -pubout -outform DER | base64 -w0 > tools/atlas/update-public.txt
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
echo "package: name='com.tessera.atlas.app' versionCode='1000000' versionName='1.0.0'"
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
} else if (sub === 'edit' && draft.assets.length === 6) fs.writeFileSync(state + '.ready', 'ok');
else process.exit(3);
STUB
chmod +x "$fixture/bin/gh"
test "$(command -v gh)" = "$fixture/bin/gh"
reject env INTERRUPT=1 node tools/atlas/publish-release.mjs
test ! -e "$CALLS.draft.ready"
# Two updates wait: one for the AFFiNE in this commit, one for another AFFiNE.
other=$(git commit-tree HEAD^{tree} -m other)
echo "{\"tip\":\"$other\"}" > .atlas-sync/unpublished.json
node tools/atlas/publish-release.mjs
test -e "$CALLS.draft.ready"
test -f .atlas-sync/unpublished.json
# The answer of GitHub to the last step was lost, so the same release runs again.
echo "{\"tip\":\"$(git rev-parse HEAD)\"}" > .atlas-sync/unpublished.json
node -e 'const fs=require("fs"), f=process.env.CALLS+".draft", d=JSON.parse(fs.readFileSync(f)); d.isDraft=false; fs.writeFileSync(f, JSON.stringify(d))'
node tools/atlas/publish-release.mjs
test ! -f .atlas-sync/unpublished.json
# A published release that lacks a file is never touched.
node -e 'const fs=require("fs"), f=process.env.CALLS+".draft", d=JSON.parse(fs.readFileSync(f)); d.assets.pop(); fs.writeFileSync(f, JSON.stringify(d))'
reject node tools/atlas/publish-release.mjs
node -e 'const fs=require("fs"), f="releases/latest.json", data=JSON.parse(fs.readFileSync(f)); data.signature="AAAA"; fs.writeFileSync(f, JSON.stringify(data))'
(cd releases && sha256sum Atlas* latest.json > SHA256SUMS.txt)
reject "${publish[@]}"
echo 'All release checks passed'
