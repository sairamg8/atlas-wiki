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
# The login shells of the release script find the stubs through `nvm use`.
echo "nvm() { PATH='$fixture/bin':\$PATH; }" > "$HOME/.nvm/nvm.sh"
cat > "$fixture/bin/yarn" <<'STUB'
#!/bin/sh
echo "$*" >> "$CALLS"
[ "$*" != "$FAIL" ]
STUB
# Host and box steps both run right here.
printf '#!/bin/sh\nexec "$@"\n' > "$fixture/bin/distrobox-host-exec"
printf '#!/bin/sh\nshift 3\nexec "$@"\n' > "$fixture/bin/distrobox"
chmod +x "$fixture"/bin/*
export PATH="$fixture/bin:$PATH"

cd "$fixture/repo"
git init -qb atlas
git config user.name "Atlas test"
git config user.email "test@localhost"
mkdir -p scripts tools packages/frontend/apps/electron
cp "$repo/scripts/atlas-release.mjs" scripts/
cp -R "$repo/tools/atlas" tools/
echo '{"version":"1.0.0"}' > packages/frontend/apps/electron/package.json
printf '.env.local\n.release-logs/\nreleases/\n' > .gitignore
touch .env.local
git add . && git commit -qm base

fresh='install --immutable
affine init
workspace @affine/templates build'
native='workspace @affine/native build --no-js --dts ../../../.release-logs/native.d.ts'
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
echo 'All release checks passed'
