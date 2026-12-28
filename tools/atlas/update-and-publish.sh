#!/usr/bin/env bash
# "Update" in Settings > About > AFFiNE updates (or run by hand): take the
# AFFiNE release on offer (.atlas-sync/offer.json, written by a passing dry run),
# merge it into atlas with every check (upstream-sync.sh auto), build the
# packages (npm run release) and publish them (npm run release:publish).
# Installed apps then update themselves. Progress goes to .atlas-sync/status.json.
#
#   update-and-publish.sh [<tag> <commit>]
#   update-and-publish.sh --publish     (only step 2, after a failed build)
#
# The app passes the release the user approved; anything else on offer is
# refused. With or without it, only the commit that passed the dry run is merged:
# an upstream tag that moved since stops the update.
set -eo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
  nvm use 22 >/dev/null
fi
export GIT_TERMINAL_PROMPT=0
report=.atlas-sync
tools=tools/atlas
mkdir -p "$report"
exec 7>"$report/update.lock"
flock -n 7 || { echo 'An update is already running' >&2; exit 1; }

sstat() { node "$tools/sync-status.mjs" "$report" "$@" || true; }
notify() {
  [[ ${ATLAS_NO_NOTIFY:-0} != 1 ]] || return 0
  if command -v notify-send >/dev/null; then
    notify-send -a 'Atlas Wiki' "$1" "$2" || true
  elif command -v distrobox-host-exec >/dev/null; then
    distrobox-host-exec notify-send -a 'Atlas Wiki' "$1" "$2" || true
  fi
}

# A merged release that still has to be published. It stays after a failed build,
# and the daily check does not touch it.
unpublished=$report/unpublished.json
offer=$report/offer.json
[[ ${1:-} != --publish ]] || offer=$unpublished
[[ -f $offer ]] || { echo 'No AFFiNE update on offer' >&2; exit 1; }
field() { node -p "require('./$offer').$1"; }
tag=$(field tag)
ref=$(field ref)
channel=$(field channel)
tip=$(field tip)
base=$(field base)
if [[ ${1:-} != --publish && -f $unpublished ]]; then
  echo 'A merged release is still waiting for publication' >&2
  exit 1
fi
if [[ ${1:-} != --publish ]]; then
  if [[ $# -gt 0 && ( ${1:-} != "$tag" || ${2:-} != "$tip" ) ]]; then
    echo "Approved AFFiNE ${1:-} (${2:-}), but $tag ($tip) is on offer" >&2
    notify "AFFiNE ${1:-} was not merged" 'The release on offer changed. See Settings > About > AFFiNE updates'
    exit 1
  fi

  # 1. Merge, with all checks. Tags are already fetched by the dry run. The
  # merge removes the offer.
  [[ $(git rev-parse HEAD) == "$base" ]] || {
    echo 'Checkout changed since approval' >&2
    notify "AFFiNE $tag was not merged" \
      'The checkout is not at the atlas commit that was checked. Switch to atlas and press Check now in Settings > About > AFFiNE updates'
    exit 1
  }
  approved=$(cat "$offer")
  ATLAS_SYNC_NO_FETCH=1 ATLAS_SYNC_CHANNEL=$channel ATLAS_SYNC_EXPECT_TIP=$tip \
    "$tools/upstream-sync.sh" auto "$ref" || {
    notify "AFFiNE $tag was not merged" 'See Settings > About > AFFiNE updates'
    exit 1
  }
  printf '%s\n' "$approved" > "$unpublished.tmp"
  mv "$unpublished.tmp" "$unpublished"
fi

# 2. Build and publish. Hold the sync lock so no dry run replaces this status.
version=$(node -p 'require("./package.json").version')
started=0
# On EXIT, so that a shutdown or a kill is reported too.
report_failure() {
  [[ -f $unpublished ]] || return 0
  [[ $started == 0 ]] || sstat finish stopped "Atlas Wiki $version was merged but not published. See .atlas-sync/release.log"
  notify "Atlas Wiki $version was not published" "Settings > About > AFFiNE updates can build it again"
}
trap report_failure EXIT
# The daily check may have started just after the merge: wait for it.
exec 9>"$report/sync.lock"
flock -w 7200 9 || { echo 'Another upstream check is active' >&2; exit 1; }
merged=$(git rev-parse HEAD)
check_merge() {
  if [[ $(git branch --show-current) != atlas || $(git rev-parse HEAD) != "$merged" ||
        $(git show -s --format=%P HEAD) != "$base $tip" ]]; then
    echo "Refusing to publish a checkout other than the approved AFFiNE merge" >&2
    exit 1
  fi
}
check_merge
sstat start release "$channel" "$merged"
sstat target "$tag" "$tip"
started=1
sstat step build
if [[ -f "$report/draft-v$version.json" ]]; then
  # A rebuild changes signed bytes. Resume only the original checked files.
  npm run release:publish -- --dry > "$report/release.log" 2>&1
else
  npm run release > "$report/release.log" 2>&1
fi
sstat step verify
(cd releases && sha256sum -c SHA256SUMS.txt) >> "$report/release.log" 2>&1
check_merge
sstat step publish
npm run release:publish >> "$report/release.log" 2>&1
rm "$unpublished"
sstat finish promoted "Atlas Wiki $version with AFFiNE $tag is published. Your devices update within six hours."
notify "Atlas Wiki $version is published" "Built from AFFiNE $tag. Your devices update by themselves."
