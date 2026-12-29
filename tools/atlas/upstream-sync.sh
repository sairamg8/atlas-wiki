#!/usr/bin/env bash
# Usage: upstream-sync.sh dry-run|merge|auto [ref]  OR  upstream-sync.sh check|versions
# Always test the exact candidate in isolation. Never push or sign packages.
# ATLAS_SYNC_CHANNEL picks the AFFiNE line when no ref is given:
#   stable (default) newest vX.Y.Z tag, beta newest vX.Y.Z or vX.Y.Z-beta.N tag,
#   canary the canary branch. Tags are fetched into refs/upstream-tags/ so they
#   never mix with this fork's own tags.
# The ref refs/upstream-tags/vX.Y.Z[-beta.N] switches to that version, also to an
#   older one. ATLAS_SYNC_PICKED=1: the user chose it in the app, so offer it.
# versions only fetches AFFiNE's tags and lists the versions to choose from
#   (.atlas-sync/versions.json). The app does this after it has started.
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
sstat() { [[ $status_on == 0 ]] || node "$tools/sync-status.mjs" "$report" "$@" || true; }
fail() {
  echo "Upstream check stopped. $*" >&2
  sstat finish stopped "$*"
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
source "$tools/sync-checks.bash"
base=$(git rev-parse --verify refs/heads/atlas)
action=${1:-dry-run}
[[ $action == versions ]] || status_on=1
trap 'sstat finish-if-running "Stopped unexpectedly (exit $?)"' EXIT
case $action in
  check)
    sstat start check - "$base"
    verify
    sstat finish passed 'All checks passed'
    exit 0 ;;
  dry-run|merge|auto|versions) ;;
  *) fail "Expected dry-run, merge, auto, check or versions" ;;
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
  if [[ $channel == canary || ( -n ${2:-} && $2 != refs/upstream-tags/* ) ]]; then
    spec=canary:refs/remotes/upstream/canary
  else
    spec='+refs/tags/v*:refs/upstream-tags/v*'
  fi
  sstat step fetch
  # Git may clean up in the background after this. It must not keep the lock.
  timeout 180 git -c http.lowSpeedLimit=1 -c http.lowSpeedTime=45 fetch -q --no-tags upstream "$spec" 9>&- ||
    fail "Fetch failed or timed out. No local revision will be promoted"
  # Daily canary build tags (v2026.12.16-canary.905) are never a target here.
  git for-each-ref --format='delete %(refname)' 'refs/upstream-tags/*-canary.*' |
    git update-ref --stdin
fi
# The last switch and the AFFiNE commit it brought in. Every switch, up or down,
# is a merge commit with that commit as its second parent.
switches=$(git log --topo-order --format=%H --grep='^chore(atlas): merge checked AFFiNE' "$base")
last=${switches%%$'\n'*}
from_label=
if [[ -n $last ]]; then
  from_label=$(git log -1 --format=%s "$last")
  from_label=${from_label##* }
  node "$tools/affine-versions.mjs" "$report" "$last^2" "$from_label"
fi
[[ $action != versions ]] || exit 0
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
[[ ( -n ${2:-} && ${ATLAS_SYNC_PICKED:-0} != 1 ) || $channel != "$followed" ]] || offers=1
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
# Is the wanted AFFiNE older? By version, or by commit when one has none.
is_older() {
  case $(node "$tools/affine-versions.mjs" compare "$label" "$from_label") in
    -*) return 0 ;;
    0) ! git merge-base --is-ancestor "$from" "$tip" ;;
    *) return 1 ;;
  esac
}
from=$(git rev-parse -q --verify "${last:-none}^2^{commit}" || git merge-base "$base" "$tip")
# A version chosen by name may be older. A check of a line only looks for newer ones.
if [[ $tip == "$from" ]] ||
  { [[ ${2:-} != refs/upstream-tags/* ]] && git merge-base --is-ancestor "$tip" "$base"; }; then
  [[ $offers == 0 && -z ${ATLAS_SYNC_EXPECT_TIP:-} ]] || sstat offer-clear
  message="Already up to date with AFFiNE $label"
  [[ $tip == "$from" || -n ${2:-} ]] || message="No $channel AFFiNE is newer than $label. Atlas has $from_label"
  sstat finish up-to-date "$message"
  echo "$message"
  exit 0
fi
mapfile -t database < "$tools/database-paths.txt"
one_way=
if ! git diff --quiet "$from" "$tip" -- "${database[@]}"; then
  ! is_older ||
    fail "AFFiNE $label uses another database and could not open your notes. Nothing was changed"
  one_way=one-way
fi
[[ $action == dry-run ]] || clean_atlas
# A power cut leaves its scratch copy behind, with gigabytes of packages.
for left in "$report"/check.*/; do
  [[ ! -f "$left/tree/.git" ]] || git worktree remove -f -f "$left/tree" || true
  rm -rf -- "$left"
done
temp=$(mktemp -d "$report/check.XXXXXXXX")
candidate="$temp/tree"
cleanup() {
  cd "$root"
  if [[ -f "$candidate/.git" ]]; then git worktree remove --force "$candidate"; fi
  rmdir "$temp"
}
trap 'rc=$?; cleanup; sstat finish-if-running "Stopped unexpectedly (exit $rc)"' EXIT
sstat step merge
# Merge against the AFFiNE version that is in atlas now. Git itself would call an
# older version merged already.
ours=$(git commit-tree "$base^{tree}" -p "$from" -m atlas)
theirs=$(git commit-tree "$tip^{tree}" -p "$from" -m "AFFiNE $label")
git worktree add -q --detach "$candidate" "$ours"
cd "$candidate"
if ! git merge --no-commit --no-ff "$theirs"; then
  git rev-parse -q --verify MERGE_HEAD >/dev/null || fail 'Merge did not start'
fi
# Only keep deliberate removals. Never discard a content/rename conflict.
mapfile -t removed < <(prefixes)
git rm -q -rf --ignore-unmatch -- "${removed[@]}"
if [[ $switches == *$'\n'* ]]; then
  before=${switches#*$'\n'}
  node "$tools/reuse-merges.mjs" "$last" "${before%%$'\n'*}^2" "$tip"
fi
node "$tools/resolve-overlays.mjs" 2> "$report/overlays.log" ||
  fail "$(sed -n '/^Error: /{s///p;q}' "$report/overlays.log"). See $report/overlays.log"
git diff --name-only --diff-filter=U > "$report/conflicts.txt"
# Before the other checks: a file in conflict still holds AFFiNE's side.
grep -Fxvq -e Cargo.lock -e yarn.lock "$report/conflicts.txt" &&
  fail "Review conflicts in $report/conflicts.txt"
guard_native
# AFFiNE changes the lock files for its server too, which is removed here. Take
# AFFiNE's versions and let cargo drop what no crate of ours needs.
if grep -Fxq Cargo.lock "$report/conflicts.txt"; then
  git checkout --theirs -- Cargo.lock
  check cargo-lock env PATH="$PATH:$HOME/.cargo/bin" cargo fetch
  git add -- Cargo.lock
fi
# Yarn puts the two sides together itself and drops the packages of the server.
if grep -Fxq yarn.lock "$report/conflicts.txt"; then
  check yarn-lock yarn install --no-immutable --mode=skip-build
  git add -- yarn.lock
fi
: > "$report/conflicts.txt"
# An upstream change must not be able to remove its own checks or change identity.
android=packages/frontend/apps/android/App/app
guarded=$(git diff --name-only "$base" -- tools/atlas .husky .yarnrc.yml .keys .env.local 'scripts/atlas-release*.mjs' \
  "$android/build.gradle" packages/frontend/apps/android/capacitor.config.ts \
  packages/frontend/apps/electron/forge.config.mjs packages/frontend/track/src packages/frontend/core/src/modules/atlas-update \
  packages/frontend/apps/electron/src/main/atlas-update.ts "$android/src/main/java/app/affine/pro/plugin/AtlasUpdatePlugin.kt" \
  "$android/src/main/java/app/affine/pro/plugin/UpdateRedirects.kt" \
  packages/frontend/core/src/utils/channel.ts packages/frontend/apps/electron/resources/icons \
  "$android/src/main/res/values/strings.xml")
# A library of the Android build changes as often as one in package.json. Every
# other line there decides the name, the version or the signature of the app.
library='^[-+]\s*(i|[a-z][A-Za-z]*I)mplementation (platform\()?(libs(\.\w+)+|"[^"$]+")\)?$'
if ! git diff -U0 "$base" -- "$android/build.gradle" | sed '1,/^+++ /d' | grep '^[-+]' | grep -qvE "$library"; then
  guarded=$(grep -vxF "$android/build.gradle" <<< "$guarded" || true)
fi
[[ -z $guarded ]] || fail "Review changes to release, guard or product identity files: ${guarded//$'\n'/, }"
# A file that AFFiNE does not have comes out as it was. Anything else would
# replace a part of Atlas.
git diff --name-only --no-renames --diff-filter=A "$from" "$base" | sort > "$report/ours.txt"
ours_changed=$(git diff --name-only --no-renames "$base" | sort | comm -12 "$report/ours.txt" -)
[[ -z $ours_changed ]] || fail "This version would change files of Atlas: ${ours_changed//$'\n'/, }"
node "$tools/brand.mjs"
git diff --name-only -z > "$report/renamed"
node "$tools/version.mjs" patch "$label"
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
  # An AFFiNE that passed every check: the app offers it.
  way=newer
  ! is_older || way=older
  [[ $offers == 0 ]] || sstat offer "$label" "$ref" "$tip" "$base" "$from_label" $way $one_way
  sstat finish passed "Dry run passed with AFFiNE $label; atlas unchanged"
  echo 'Dry run passed; atlas unchanged'
  exit 0
fi
result=$(git commit-tree "$verified" -p "$base" -p "$tip" \
  -m "chore(atlas): merge checked AFFiNE $label" -m "Upstream commit $tip, channel $channel.")
cd "$root"
clean_atlas
if [[ $action == merge ]]; then
  git branch "upstream-sync/${tip:0:12}" "$result"
  sstat finish passed "Review branch upstream-sync/${tip:0:12}"
  echo "Review upstream-sync/${tip:0:12}"
else
  git merge --ff-only "$result" 9>&-
  sstat offer-clear
  node "$tools/affine-versions.mjs" "$report" "$tip" "$label"
  sstat finish promoted "Updated atlas to AFFiNE $label (${result:0:12}). Nothing pushed."
  echo "Updated atlas to $result. Nothing pushed."
fi
