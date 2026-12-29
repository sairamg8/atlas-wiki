#!/usr/bin/env bash
# Exercise promotion and failure handling without fetching or touching atlas.
#   verify-pipeline.sh [merge|channels|switch]
# Without a name it runs every part (verify-<name>.bash) at the same time, each
# in its own temporary repository.
set -euo pipefail
repo=$(git rev-parse --show-toplevel)
part=${1:-}
if [[ -z $part ]]; then
  logs=$(mktemp -d)
  trap 'rm -rf -- "$logs"' EXIT
  declare -A runs
  for part in merge channels switch; do
    "$0" "$part" > "$logs/$part" 2>&1 & runs[$part]=$!
  done
  failed=0
  for part in "${!runs[@]}"; do
    if wait "${runs[$part]}"; then echo "Passed: $part"; continue; fi
    failed=1
    cat "$logs/$part"
    echo "FAILED: $part"
  done
  ((failed == 0)) || exit 1
  echo 'All upstream fixture checks passed'
  exit 0
fi
fixture=$(mktemp -d)
trap 'cd "$repo"; rm -rf -- "$fixture"' EXIT
export PATH="$fixture/bin:$PATH"
export ATLAS_SYNC_NO_FETCH=1 ATLAS_NO_NOTIFY=1
# Keep the runner’s nvm configuration from replacing the selected Node and stub npm.
export HOME="$fixture/home"
mkdir "$fixture/bin" "$HOME"
cat > "$fixture/bin/yarn" <<'STUB'
#!/bin/sh
echo "stubbed $*"
if [ "$*" = 'workspace @affine/templates build' ]; then touch .atlas-sync-templates; fi
if [ "$*" = 'install --no-immutable --mode=skip-build' ]; then
  grep -q '^<<<<<<<' yarn.lock || exit 1
  echo 'both sides, by yarn' > yarn.lock
fi
if [ "$1" = typecheck ]; then test -f .atlas-sync-templates || exit 1; fi
if [ "${FAIL_GATE:-}" = habits ]; then
  case "$*" in *modules/habits/__tests__*) exit 1 ;; esac
fi
[ "$1" != "${FAIL_GATE:-}" ]
STUB
chmod +x "$fixture/bin/yarn"
cat > "$fixture/bin/npm" <<'STUB'
#!/bin/sh
echo "stubbed npm $*"
if [ "$*" = "${HANG_NPM:-}" ]; then touch .atlas-sync/hangs; exec sleep 60; fi
case "$*" in
  'run release')
    mkdir -p releases && echo pkg > releases/a.rpm && (cd releases && sha256sum a.rpm > SHA256SUMS.txt)
    if [ "${CORRUPT_PACKAGE:-}" = 1 ]; then echo corrupt >> releases/a.rpm; fi ;;
  'run release:publish') echo published > releases/.published ;;
esac
[ "$*" != "${FAIL_NPM:-}" ]
STUB
chmod +x "$fixture/bin/npm"
printf '#!/bin/sh\n[ "$*" = fetch ] && echo fetched >> Cargo.lock\n' > "$fixture/bin/cargo"
chmod +x "$fixture/bin/cargo"
cd "$fixture"
git init -qb atlas
git config user.name "Atlas test"
git config user.email "test@localhost"
mkdir -p tools packages/frontend/i18n/src/resources packages/frontend/apps/android packages/frontend/apps/electron
manifests=(package.json packages/frontend/apps/{android,electron}/package.json)
set_version() {
  for file in "${manifests[@]}"; do
    if [ "$file" = package.json ]; then
      printf '{\n  "version": "%s",\n  "private": true,\n  "license": "%s"\n}\n' "$1" "${2:-MIT}" > "$file"
    else
      printf '{\n  "version": "%s"\n}\n' "$1" > "$file"
    fi
  done
}
set_version 0.27.5 MIT
cp -R "$repo/tools/atlas" tools/
printf '.atlas-sync/\n.atlas-sync-templates\nreleases/\n' > .gitignore
locale=packages/frontend/i18n/src/resources/en.json
echo '{"AFFiNE Key": "AFFiNE"}' > "$locale"
page=packages/frontend/core/src/page.tsx
mkdir -p "${page%/*}"
echo "const title = 'Welcome to AFFiNE';" > "$page"
echo 'AFFiNE front page' > README.md
echo 'AFFiNE license' > LICENSE
echo base > preserve.txt
echo base | tee yarn.lock > Cargo.lock
echo 'base'> shared.txt
crates() {
  printf '[workspace]\nmembers = [\n'
  [[ $2 != all ]] || printf '  "./packages/common/native",\n'
  printf '  "./packages/frontend/native",\n]\n\n[workspace.dependencies]\n'
  [[ $2 != all ]] || printf 'affine_common = { path = "./packages/common/native" }\n'
  printf 'affine_doc_loader = "%s"\n' "$1"
}
crates 0.5.0 all > Cargo.toml
git add . && git commit -qm base
git branch upstream-fixture
set_version 1.0.0 AGPL-3.0-only
sed -i 's/"version".*/&\n  "affineVersion": "0.27.5",/' package.json
node tools/atlas/brand.mjs
grep -Fq 'Welcome to Atlas Wiki' "$page"
echo 'Atlas front page' > README.md
echo 'Atlas AGPL-3.0-only license' > LICENSE
git rm -q preserve.txt
echo 'local'> shared.txt
echo 'without the server' | tee yarn.lock > Cargo.lock
crates 0.5.0 ours > Cargo.toml
git commit -qam local
base=$(git rev-parse HEAD)
git switch -q upstream-fixture
set_version 0.28.0 MIT
echo '{"AFFiNE Key":"AFFiNE app"}' > "$locale"
echo "const title = 'Welcome to the new AFFiNE';" > "$page"
echo "const added = 'AFFiNE is new here';" > packages/frontend/core/src/added.tsx
echo 'New AFFiNE front page' > README.md
echo 'New AFFiNE license' > LICENSE
echo 'new versions' | tee yarn.lock > Cargo.lock
crates 0.5.2 all > Cargo.toml
mkdir -p packages/common/native/src
echo 'unwanted' > packages/common/native/src/lib.rs
mkdir -p packages/frontend/core/src/blocksuite/ai
echo 'should prune' > packages/frontend/core/src/blocksuite/ai/test.ts
mkdir -p packages/frontend/core/public/fonts
echo 'proprietary' > packages/frontend/core/public/fonts/Satoshi-Regular.woff2
mkdir -p blocksuite/docs-site
echo '{}' > blocksuite/docs-site/package.json
git add . && git commit -qm upstream
git switch -q atlas
status() { node -p "const s=require('./.atlas-sync/status.json'); $1"; }
offer() { node -p "const o=require('./.atlas-sync/offer.json'); $1"; }
source "$repo/tools/atlas/verify-$part.bash"
