#!/usr/bin/env bash
# Usage: upstream-sync.sh dry-run|merge|auto [ref]  OR  upstream-sync.sh check
# Always test the exact candidate in isolation. Never push or sign packages.
# ATLAS_SYNC_CHANNEL picks the AFFiNE line when no ref is given:
#   stable (default) newest vX.Y.Z tag, beta newest vX.Y.Z or vX.Y.Z-beta.N tag,
#   canary the canary branch. Tags are fetched into refs/upstream-tags/ so they
#   never mix with this fork's own tags.
# ATLAS_SYNC_EXPECT_TIP (update-and-publish.sh) is the approved commit: stop when
#   the ref no longer points to it.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
tools="$root/tools/atlas"
report="$root/.atlas-sync"
mkdir -p "$report"
exec 9>"$report/sync.lock"
flock -n 9 || { echo "Another upstream check is active" >&2; exit 1; }
# Live status for the desktop Settings panel (.atlas-sync/status.json).
status_on=0
sstat() { node "$tools/sync-status.mjs" "$report" "$@" || true; }
fail() {
  echo "Upstream check stopped. $*" >&2
  [[ $status_on == 0 ]] || sstat finish stopped "$*"
  exit 1
}
clean_atlas() {
  [[ $(git branch --show-current) == atlas && $(git rev-parse HEAD) == "$base" ]] ||
    fail "The atlas checkout moved"
  [[ -z $(git status --porcelain) ]] || fail "Commit or put aside local edits before promotion"
  for op in MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD rebase-merge rebase-apply; do
    [[ ! -e $(git rev-parse --git-path "$op") ]] || fail "Git operation in progress"
  done
}
prefixes() { grep -vE '^\s*(#|$)' "$tools/removed-dirs.txt"; }
# A new upstream consumer must stop the update, not silently restore the crate.
guard_native() {
  local code=0
  git grep -nE '(^|[^[:alnum:]_])affine[-_]common([^[:alnum:]_]|$)|common/native([^[:alnum:]_]|$)' -- \
    Cargo.toml '*/Cargo.toml' '*.rs' "$@" > "$report/native-references.txt" || code=$?
  ((code == 1)) || fail "Review shared native references in $report/native-references.txt"
}
guards() {
  guard_native Cargo.lock
  local prefix pat why code
  while IFS= read -r prefix; do
    [[ -z $(git ls-files -- "$prefix") ]] || fail "Removed area restored: $prefix"
  done < <(prefixes)
  : > "$report/forbidden.txt"
  while IFS=$'\t' read -r pat why; do
    case "$pat" in ''|'#'*) continue ;; esac
    code=0
    git grep -n -I -E -e "$pat" -- packages/frontend tools/cli \
      ':!**/*.spec.ts' ':!**/*.spec.tsx' ':!**/__tests__/**' \
      ':!packages/frontend/i18n/**' ':!packages/frontend/admin/**' > "$report/matches" || code=$?
    ((code <= 1)) || fail "Pattern search failed: $why"
    awk -F: 'NR==FNR {allow[$0]=1;next} !($1 in allow)' \
      "$tools/forbidden-allow.txt" "$report/matches" >> "$report/forbidden.txt"
  done < "$tools/forbidden.txt"
  [[ ! -s "$report/forbidden.txt" ]] || fail "See $report/forbidden.txt"
  node "$tools/brand.mjs" --check
  git diff --check "$base"
}
check() {
  local name=$1
  shift
  echo "Checking $name"
  sstat step "$name"
  if ! "$@" > "$report/$name.log" 2>&1; then
    if [[ $name == tsc ]]; then
      grep -m10 'error TS' "$report/$name.log" || tail -20 "$report/$name.log"
    else
      tail -20 "$report/$name.log"
    fi
    fail "See $report/$name.log"
  fi
}
verify() {
  sstat step guards
  guards
  check tsc yarn typecheck
  check oxlint yarn lint:ox
  check drive yarn vitest run \
    packages/frontend/apps/android/src/gdrive/native-fetch.spec.ts \
    packages/frontend/tessera-module/src/hooks/useDriveSync.spec.ts \
    packages/frontend/tessera-module/src/hooks/useDriveSyncEffects.spec.ts \
    packages/frontend/tessera-module/src/hooks/useTodosPlatform.spec.ts \
    packages/frontend/core/src/desktop/pages/workspace/trashed-folders.spec.tsx \
    packages/frontend/core/src/modules/canvas/__tests__/template.spec.ts \
    packages/frontend/core/src/components/gdrive-auto-sync \
    packages/common/nbstore/src/telemetry/__tests__/queue.spec.ts \
    packages/common/nbstore/src/impls/gdrive/__tests__ \
    packages/common/nbstore/src/__tests__/sync.spec.ts --maxWorkers=2
  check habits yarn vitest run \
    packages/frontend/core/src/modules/habits/__tests__ \
    packages/frontend/core/src/desktop/pages/workspace/habits \
    packages/frontend/core/src/modules/atlas-update --maxWorkers=2
  check atlas-shared yarn workspace @atlas/shared test
  check todos-core yarn workspace @tessera/core test
  check todos yarn workspace @tessera/module test
  check reminders yarn workspace @affine/electron vitest run \
    test/main/tessera-focus.spec.ts test/main/tessera-reminders.spec.ts \
    test/main/tessera-repeat-reminders.spec.ts test/main/tessera-weekly-reminders.spec.ts \
    test/main/protocol.spec.ts test/main/atlas-update test/main/atlas-upstream.spec.ts
}
base=$(git rev-parse --verify refs/heads/atlas)
action=${1:-dry-run}
status_on=1
trap 'sstat finish-if-running "Stopped unexpectedly (exit $?)"' EXIT
case $action in
  check)
    sstat start check - "$base"
    verify
    sstat finish passed 'All checks passed'
    exit 0 ;;
  dry-run|merge|auto) ;;
  *) fail "Expected dry-run, merge, auto or check" ;;
esac
sstat start "$action" "${ATLAS_SYNC_CHANNEL:-stable}" "$base"
[[ $action != auto ]] || clean_atlas
channel=${ATLAS_SYNC_CHANNEL:-stable}
case $channel in
  stable|beta|canary) ;;
  *) fail "ATLAS_SYNC_CHANNEL must be stable, beta or canary" ;;
esac
# Newest upstream tag of the channel. A stable vX.Y.Z sorts after its betas.
newest_tag() {
  git for-each-ref --format='%(refname:lstrip=2)' refs/upstream-tags/ |
    awk -v channel="$channel" '
      match($0, /^v[0-9]+\.[0-9]+\.[0-9]+$/) { print substr($0, 2) ".999999\t" $0; next }
      channel == "beta" && match($0, /^v[0-9]+\.[0-9]+\.[0-9]+-beta\.[0-9]+$/) {
        key = substr($0, 2); sub(/-beta\./, ".", key); print key "\t" $0
      }' |
    sort -V -k1,1 | tail -1 | cut -f2
}
if [[ ${ATLAS_SYNC_NO_FETCH:-0} != 1 ]]; then
  case "$(git remote get-url upstream)" in
    https://github.com/toeverything/AFFiNE.git|git@github.com:toeverything/AFFiNE.git) ;;
    *) fail 'Verify the upstream remote before running automatic updates' ;;
  esac
  if [[ -n ${2:-} || $channel == canary ]]; then
    spec=canary:refs/remotes/upstream/canary
  else
    spec='+refs/tags/v*:refs/upstream-tags/v*'
  fi
  sstat step fetch
  timeout 180 git -c http.lowSpeedLimit=1 -c http.lowSpeedTime=45 fetch -q --no-tags upstream "$spec" ||
    fail "Fetch failed or timed out. No local revision will be promoted"
  # Daily canary build tags (v2026.12.16-canary.905) are never a target here.
  git for-each-ref --format='delete %(refname)' 'refs/upstream-tags/*-canary.*' |
    git update-ref --stdin
fi
label=
if [[ -n ${2:-} ]]; then
  ref=$2
  [[ $ref != refs/upstream-tags/* ]] || label=${ref#refs/upstream-tags/}
elif [[ $channel == canary ]]; then
  ref=upstream/canary
else
  label=$(newest_tag)
  [[ -n $label ]] || fail "No $channel AFFiNE tag in refs/upstream-tags/. Fetch tags first"
  ref=refs/upstream-tags/$label
fi
tip=$(git rev-parse --verify --end-of-options "$ref^{commit}")
label=${label:-${tip:0:12}}
printf '%s\n' "$label" > "$report/upstream-tag.txt"
printf 'Base %s\nUpstream %s (%s, %s)\n' "$base" "$tip" "$label" "$channel"
sstat target "$label" "$tip"
# The app offers releases of the line it follows (.atlas-sync/channel) only. A
# check by hand of another line or of a named ref never touches that offer.
offers=0
followed=$(cat "$report/channel" 2>/dev/null || true)
[[ $followed == beta ]] || followed=stable
[[ -n ${2:-} || $channel != "$followed" ]] || offers=1
if [[ -n ${ATLAS_SYNC_EXPECT_TIP:-} && $tip != "$ATLAS_SYNC_EXPECT_TIP" ]]; then
  # Withdraw it: the next check offers the new commit once it has passed.
  sstat offer-clear
  fail "AFFiNE $label changed after it was approved. Check again before updating"
fi
# Git counts the commits of a reverted merge as merged. Every later update would
# leave their changes out, without a conflict.
for undo in $(git log --format=%H --grep='^Revert "\(Reapply "\)*chore(atlas): merge checked AFFiNE' "$base" --not "$tip"); do
  [[ -n $(git log -1 --format=%h --grep="^This reverts commit $undo" "$base" --not "$tip") ]] ||
    fail "An AFFiNE version was taken back in ${undo:0:12}. Put it back first: git revert $undo"
done
if git merge-base --is-ancestor "$tip" "$base"; then
  [[ $offers == 0 && -z ${ATLAS_SYNC_EXPECT_TIP:-} ]] || sstat offer-clear
  sstat finish up-to-date "Already up to date with AFFiNE $label"
  echo "Already up to date with AFFiNE $label"
  exit 0
fi
# The daily check skips a release that already passed on this exact atlas.
if [[ $action == dry-run && ${ATLAS_SYNC_SKIP_CHECKED:-0} == 1 && -f $report/offer.json ]] &&
  node -e 'const o = require(process.argv[1]); process.exit(o.tip === process.argv[2] && o.base === process.argv[3] ? 0 : 1)' \
    "$report/offer.json" "$tip" "$base"; then
  sstat finish passed "AFFiNE $label already passed every check; waiting for Update"
  echo "Already checked AFFiNE $label"
  exit 0
fi
[[ $action == dry-run ]] || clean_atlas
: > "$report/conflicts.txt"
temp=$(mktemp -d "$report/check.XXXXXXXX")
candidate="$temp/tree"
cleanup() {
  cd "$root"
  if [[ -f "$candidate/.git" ]]; then git worktree remove --force "$candidate"; fi
  rmdir "$temp"
}
trap 'rc=$?; cleanup; sstat finish-if-running "Stopped unexpectedly (exit $rc)"' EXIT
sstat step merge
git worktree add -q --detach "$candidate" "$base"
cd "$candidate"
if ! git merge --no-commit --no-ff "$tip"; then
  git rev-parse -q --verify MERGE_HEAD >/dev/null || fail 'Merge did not start'
fi
# Only keep deliberate removals. Never discard a content/rename conflict.
while IFS= read -r prefix; do
  git rm -q -rf --ignore-unmatch -- "$prefix"
done < <(prefixes)
node "$tools/resolve-overlays.mjs"
guard_native
git diff --name-only --diff-filter=U > "$report/conflicts.txt"
# AFFiNE changes the lock file for its server too, which is removed here. Take
# AFFiNE's versions and let cargo drop what no crate of ours needs.
if [[ $(< "$report/conflicts.txt") == Cargo.lock ]]; then
  git checkout --theirs -- Cargo.lock
  check cargo-lock env PATH="$PATH:$HOME/.cargo/bin" cargo fetch
  git add -- Cargo.lock
  : > "$report/conflicts.txt"
fi
[[ ! -s "$report/conflicts.txt" ]] || fail "Review conflicts in $report/conflicts.txt"
# An upstream change must not be able to remove its own checks or change identity.
git diff --quiet "$base" -- tools/atlas .husky .yarnrc.yml .keys .env.local 'scripts/atlas-release*.mjs' \
  packages/frontend/apps/android/App/app/build.gradle packages/frontend/apps/android/capacitor.config.ts \
  packages/frontend/apps/electron/forge.config.mjs packages/frontend/track/src packages/frontend/core/src/modules/atlas-update \
  packages/frontend/apps/electron/src/main/atlas-update.ts packages/frontend/apps/android/App/app/src/main/java/app/affine/pro/plugin/AtlasUpdatePlugin.kt \
  packages/frontend/apps/android/App/app/src/main/java/app/affine/pro/plugin/UpdateRedirects.kt \
  packages/frontend/core/src/utils/channel.ts packages/frontend/apps/electron/resources/icons \
  packages/frontend/apps/android/App/app/src/main/res/values/strings.xml ||
  fail "Review changes to release, guard or product identity files"
node "$tools/brand.mjs"
git diff --name-only -z > "$report/renamed"
node "$tools/version.mjs" patch
git add -u
guards
check install yarn install --immutable --mode=skip-build
check init yarn affine init
# A fresh checkout omits the whiteboard JSON extracted by this workspace's
# postinstall. Generate it from tracked archives, never from the main checkout.
check templates yarn workspace @affine/templates build
# A longer product name can move a line break.
check rename-format xargs -0 -r yarn oxfmt --no-error-on-unmatched-pattern < "$report/renamed"
xargs -0 -r git add -- < "$report/renamed"
git diff --cached --name-only --diff-filter=ACMR -z > "$report/paths"
check format xargs -0 -r yarn oxfmt --check --no-error-on-unmatched-pattern < "$report/paths"
if ! git diff --quiet; then
  git diff --name-only > "$report/generated.txt"
  fail "Workspace generation changed tracked files. See $report/generated.txt"
fi
verified=$(git write-tree)
verify
git diff --quiet && [[ $(git write-tree) == "$verified" ]] || fail "Candidate changed during checks"
git diff --stat "$base" > "$report/changes.txt"
if [[ $action == dry-run ]]; then
  # A newer AFFiNE that passed every check: the app offers Update / Not now.
  [[ $offers == 0 ]] || sstat offer "$label" "$ref" "$tip" "$base"
  sstat finish passed "Dry run passed with AFFiNE $label; atlas unchanged"
  echo 'Dry run passed; atlas unchanged'
  exit 0
fi
git commit -qm "chore(atlas): merge checked AFFiNE $label" -m "Upstream commit $tip, channel $channel."
[[ $(git rev-parse 'HEAD^{tree}') == "$verified" ]] || fail 'Commit differs from tested tree'
result=$(git rev-parse HEAD)
cd "$root"
clean_atlas
if [[ $action == merge ]]; then
  git branch "upstream-sync/${tip:0:12}" "$result"
  sstat finish passed "Review branch upstream-sync/${tip:0:12}"
  echo "Review upstream-sync/${tip:0:12}"
else
  [[ $(git rev-parse "$result^1") == "$base" && $(git rev-parse "$result^2") == "$tip" ]] ||
    fail "Unexpected merge parents"
  git merge --ff-only "$result"
  sstat offer-clear
  sstat finish promoted "Updated atlas to AFFiNE $label (${result:0:12}). Nothing pushed."
  echo "Updated atlas to $result. Nothing pushed."
fi
