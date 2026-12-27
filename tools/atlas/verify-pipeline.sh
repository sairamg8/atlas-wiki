#!/usr/bin/env bash
# Exercise promotion and failure handling without fetching or touching atlas.
set -euo pipefail
repo=$(git rev-parse --show-toplevel)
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
      printf '{\n  "version": "%s",\n  "license": "%s"\n}\n' "$1" "${2:-MIT}" > "$file"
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
echo base > Cargo.lock
echo 'base'> shared.txt
git add . && git commit -qm base
git branch upstream-fixture
set_version 1.0.0 AGPL-3.0-only
node tools/atlas/brand.mjs
grep -Fq 'Welcome to Atlas Wiki' "$page"
echo 'Atlas front page' > README.md
echo 'Atlas AGPL-3.0-only license' > LICENSE
git rm -q preserve.txt
echo 'local'> shared.txt
echo 'without the server' > Cargo.lock
git commit -qam local
base=$(git rev-parse HEAD)
git switch -q upstream-fixture
set_version 0.28.0 MIT
echo '{"AFFiNE Key":"AFFiNE app"}' > "$locale"
echo "const title = 'Welcome to the new AFFiNE';" > "$page"
echo "const added = 'AFFiNE is new here';" > packages/frontend/core/src/added.tsx
echo 'New AFFiNE front page' > README.md
echo 'New AFFiNE license' > LICENSE
echo 'new versions' > Cargo.lock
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
echo 'local edit' >> shared.txt
if tools/atlas/upstream-sync.sh auto upstream-fixture; then exit 1; fi
test "$(tail -1 shared.txt)" = 'local edit'
echo 'local' > shared.txt
tools/atlas/upstream-sync.sh dry-run upstream-fixture
test "$(git rev-parse HEAD)" = "$base"
status() { node -p "const s=require('./.atlas-sync/status.json'); $1"; }
test "$(status 's.state')" = passed
test "$(status 's.steps.map(x=>x.state).join()')" = "$(status 's.steps.map(()=>"ok").join()')"
if FAIL_GATE=typecheck tools/atlas/upstream-sync.sh auto upstream-fixture; then exit 1; fi
test "$(git rev-parse HEAD)" = "$base"
test "$(status 's.state')" = stopped
test "$(status 's.steps.at(-1).name + "/" + s.steps.at(-1).state')" = tsc/failed
if FAIL_GATE=habits tools/atlas/upstream-sync.sh auto upstream-fixture; then exit 1; fi
test "$(git rev-parse HEAD)" = "$base"
test "$(status 's.steps.at(-1).name + "/" + s.steps.at(-1).state')" = habits/failed
tools/atlas/upstream-sync.sh auto upstream-fixture
grep -q '"AFFiNE Key":"Atlas Wiki app"' packages/frontend/i18n/src/resources/en.json
grep -Fq 'Welcome to the new Atlas Wiki' "$page"
grep -Fq 'Atlas Wiki is new here' packages/frontend/core/src/added.tsx
grep -Fxq 'Atlas front page' README.md
grep -Fxq 'Atlas AGPL-3.0-only license' LICENSE
grep -Fq '"license": "AGPL-3.0-only"' package.json
test "$(cat Cargo.lock)" = $'new versions\nfetched'
test ! -f packages/frontend/core/src/blocksuite/ai/test.ts
test ! -f packages/frontend/core/public/fonts/Satoshi-Regular.woff2
test ! -e blocksuite/docs-site
for file in "${manifests[@]}"; do grep -Fq '"version": "1.0.1"' "$file"; done
test "$(git rev-parse HEAD^2)" = "$(git rev-parse upstream-fixture)"
test ! -e packages/common/native
before_native=$(git rev-parse HEAD)
git switch -qc native-upstream upstream-fixture
mkdir -p packages/frontend/native
echo 'affine_common = { workspace = true }' > packages/frontend/native/Cargo.toml
git add packages/frontend/native/Cargo.toml
git commit -qm 'Upstream requires the removed crate'
git switch -q atlas
if tools/atlas/upstream-sync.sh auto native-upstream; then exit 1; fi
grep -q 'affine_common' .atlas-sync/native-references.txt
test "$(git rev-parse HEAD)" = "$before_native"
test ! -e packages/common/native
git switch -qc delete-modify upstream-fixture
echo upstream > preserve.txt
git commit -qam modify
git switch -q atlas
base=$(git rev-parse HEAD)
if tools/atlas/upstream-sync.sh auto delete-modify; then exit 1; fi
grep -Fxq preserve.txt .atlas-sync/conflicts.txt
test "$(status 's.conflicts.join()')" = preserve.txt
test "$(git rev-parse HEAD)" = "$base"
test ! -f preserve.txt
base=$(git rev-parse HEAD)
git switch -q upstream-fixture
echo upstream > shared.txt
git commit -qam conflict
git switch -q atlas
if tools/atlas/upstream-sync.sh auto upstream-fixture; then exit 1; fi
test "$(git rev-parse HEAD)" = "$base"
test "$(cat shared.txt)" = local
test -z "$(git status --porcelain)"
test "$(git worktree list --porcelain | grep -c '^worktree ')" = 1
git switch -qc blocked atlas
echo 'import "@sentry/browser"' > packages/frontend/forbidden.ts
git add packages/frontend/forbidden.ts
git commit -qm blocked
git switch -q atlas
if tools/atlas/upstream-sync.sh auto blocked; then exit 1; fi
test "$(git rev-parse HEAD)" = "$base"
grep -q 'forbidden.ts' .atlas-sync/forbidden.txt
git switch -qc identity atlas
mkdir -p packages/frontend/apps/android/App/app
echo 'applicationId = "wrong"' > packages/frontend/apps/android/App/app/build.gradle
git add . && git commit -qm identity
git switch -q atlas
if tools/atlas/upstream-sync.sh auto identity; then exit 1; fi
test "$(git rev-parse HEAD)" = "$base"

# Exercise a future rename without changing the actual product.
echo '{"displayName":"Next Name","previousNames":["AFFiNE","Tessera Atlas","Atlas Wiki"]}' > tools/atlas/brand.json
node tools/atlas/brand.mjs
grep -Fq '"AFFiNE Key":"Next Name app"' "$locale"
grep -Fq 'Welcome to the new Next Name' "$page"
git commit -qam rename
git switch -qc translated delete-modify^
echo '{"AFFiNE Key":"New AFFiNE translation"}' > "$locale"
git commit -qam translations
git switch -q atlas
tools/atlas/upstream-sync.sh auto translated
grep -Fq '"AFFiNE Key":"New Next Name translation"' "$locale"
echo '{"AFFiNE Key":"Custom local text"}' > "$locale"
git commit -qam custom
base=$(git rev-parse HEAD)
git switch -q translated
echo '{"AFFiNE Key":"Unrelated new text"}' > "$locale"
git commit -qam translated
git switch -q atlas
if tools/atlas/upstream-sync.sh auto translated; then exit 1; fi
grep -Fxq "$locale" .atlas-sync/conflicts.txt
test "$(git rev-parse HEAD)" = "$base"
test -z "$(git status --porcelain)"
test "$(git worktree list --porcelain | grep -c '^worktree ')" = 1

# Channels: stable takes the newest vX.Y.Z, beta also takes newer betas, and
# canary-style tags never count. A tag already in atlas is "up to date".
git switch -qc release delete-modify^
git update-ref refs/upstream-tags/v0.28.0 HEAD
echo one > release-one.txt
git add release-one.txt && git commit -qm 'upstream 0.28.1'
git update-ref refs/upstream-tags/v0.28.1 HEAD
echo two > release-two.txt
git add release-two.txt && git commit -qm 'upstream 0.29.0 beta'
git update-ref refs/upstream-tags/v0.29.0-beta.1 HEAD
git update-ref refs/upstream-tags/v0.28.1-beta.3 HEAD
git update-ref refs/upstream-tags/v2026.12.16-canary.905 HEAD
git switch -q atlas
base=$(git rev-parse HEAD)
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
test "$(cat .atlas-sync/upstream-tag.txt)" = v0.28.1
test "$(git rev-parse HEAD)" = "$base"
test "$(node -p "require('./.atlas-sync/offer.json').tag")" = v0.28.1
ATLAS_SYNC_SKIP_CHECKED=1 tools/atlas/upstream-sync.sh dry-run | grep -Fq 'Already checked AFFiNE v0.28.1'
# A check of another line, or of a ref by hand, leaves the followed offer alone.
offer() { node -p "const o=require('./.atlas-sync/offer.json'); $1"; }
ATLAS_SYNC_CHANNEL=beta tools/atlas/upstream-sync.sh dry-run
test "$(cat .atlas-sync/upstream-tag.txt)" = v0.29.0-beta.1
test "$(offer 'o.channel + " " + o.tag')" = 'stable v0.28.1'
git update-ref refs/remotes/upstream/canary release
ATLAS_SYNC_CHANNEL=canary tools/atlas/upstream-sync.sh dry-run
tools/atlas/upstream-sync.sh dry-run release
tools/atlas/upstream-sync.sh dry-run atlas | grep -Fq "Already up to date"
test "$(offer 'o.channel + " " + o.tag')" = 'stable v0.28.1'
echo beta > .atlas-sync/channel
ATLAS_SYNC_CHANNEL=beta tools/atlas/upstream-sync.sh dry-run
test "$(offer 'o.channel + " " + o.tag')" = 'beta v0.29.0-beta.1'
echo stable > .atlas-sync/channel
if ATLAS_SYNC_CHANNEL=nightly tools/atlas/upstream-sync.sh dry-run; then exit 1; fi
# Following stable again: offer v0.28.1 again.
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
# Update takes only the approved release: not another tag, and not the same tag
# after it moved to another commit.
approved=$(offer o.tip)
if tools/atlas/update-and-publish.sh v0.29.0-beta.1 "$approved"; then exit 1; fi
if tools/atlas/update-and-publish.sh v0.28.1 "$base"; then exit 1; fi
test -f .atlas-sync/offer.json
git update-ref refs/upstream-tags/v0.28.1 release
if tools/atlas/update-and-publish.sh v0.28.1 "$approved"; then exit 1; fi
test "$(git rev-parse HEAD)" = "$base"
test ! -f .atlas-sync/offer.json
test ! -f releases/.published
status s.message | grep -Fq 'changed after it was approved'
git update-ref refs/upstream-tags/v0.28.1 "$approved"
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
# Update: a failing build merges but does not publish, then the real one.
if FAIL_NPM='run release' tools/atlas/update-and-publish.sh; then exit 1; fi
test "$(status s.state)" = stopped
test ! -f releases/.published
# The daily check does not forget it. A build that is killed is reported too.
merged=$(git rev-parse HEAD)
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
test "$(status s.state)" = up-to-date
HANG_NPM='run release' tools/atlas/update-and-publish.sh --publish & build=$!
until test -f .atlas-sync/hangs; do sleep 0.1; done
test "$(status 's.action + " " + s.state')" = 'release running'
pkill -P $build sleep
if wait $build; then exit 1; fi
test "$(status 's.action + " " + s.state')" = 'release stopped'
# A damaged package must never reach the publisher. A retry must rebuild it.
if CORRUPT_PACKAGE=1 tools/atlas/update-and-publish.sh --publish; then exit 1; fi
test "$(status 's.steps.at(-1).name + "/" + s.steps.at(-1).state')" = verify/failed
test ! -f releases/.published
test -f .atlas-sync/unpublished.json
# Again, while another check still runs: wait for it, then only build.
flock .atlas-sync/sync.lock sleep 3 &
sleep 0.5
tools/atlas/update-and-publish.sh --publish
test "$(git rev-parse HEAD)" = "$merged"
test "$(status 's.state + " " + s.tag')" = 'promoted v0.28.1'
rm releases/.published
if tools/atlas/update-and-publish.sh --publish; then exit 1; fi
test ! -f releases/.published
git reset -q --hard "$base"
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
tools/atlas/update-and-publish.sh v0.28.1 "$approved"
test -f releases/.published
test "$(node -p "const s=require('./.atlas-sync/status.json'); s.action + ' ' + s.state + ' ' + s.steps.map(x=>x.name).join()")" = 'release promoted build,verify,publish'
test ! -f .atlas-sync/offer.json
if tools/atlas/update-and-publish.sh; then exit 1; fi
test "$(git rev-parse HEAD^2)" = "$(git rev-parse refs/upstream-tags/v0.28.1)"
git log -1 --format=%s | grep -Fxq 'chore(atlas): merge checked AFFiNE v0.28.1'
merged=$(git rev-parse HEAD)
tools/atlas/upstream-sync.sh auto | grep -Fq 'Already up to date with AFFiNE v0.28.1'
test "$(status 's.state + " " + s.tag')" = 'up-to-date v0.28.1'
test "$(grep -c . .atlas-sync/history.jsonl)" -gt 5
test "$(git rev-parse HEAD)" = "$merged"

# AFFiNE v0.28.1 is taken back. No update may run until it is put back, because
# its changes would be missing from then on.
git revert -m 1 --no-edit "$merged" > /dev/null
undo=$(git rev-parse HEAD)
test ! -f release-one.txt
for channel in stable beta; do
  if ATLAS_SYNC_CHANNEL=$channel tools/atlas/upstream-sync.sh dry-run; then exit 1; fi
  status s.message | grep -Fq "git revert $undo"
done
git revert --no-edit "$undo" > /dev/null
ATLAS_SYNC_CHANNEL=beta tools/atlas/upstream-sync.sh auto
test -f release-one.txt && test -f release-two.txt
test -z "$(git status --porcelain)"
echo 'All upstream fixture checks passed'
