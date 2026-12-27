#!/usr/bin/env bash
# Daily task from the user timer (install-timer.sh), run from the repository
# root. Checks for a newer AFFiNE release on the line saved in
# .atlas-sync/channel (stable or beta; ATLAS_SYNC_CHANNEL overrides) with a
# full dry run. Nothing is merged, built or published here: when
# a new release passes, the user is told once and chooses Update or Not now in
# Settings > About > AFFiNE updates (Update runs update-and-publish.sh).
set -eo pipefail
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
  nvm use 22 >/dev/null
fi
export GIT_TERMINAL_PROMPT=0
mkdir -p .atlas-sync
exec >> .atlas-sync/scheduled.log 2>&1
date --iso-8601=seconds

# Desktop notification; never fails the run. Inside the distrobox, ask the host.
notify() {
  [[ ${ATLAS_NO_NOTIFY:-0} != 1 ]] || return 0
  if command -v notify-send >/dev/null; then
    notify-send -a 'Atlas Wiki' "$1" "$2" || true
  elif command -v distrobox-host-exec >/dev/null; then
    distrobox-host-exec notify-send -a 'Atlas Wiki' "$1" "$2" || true
  fi
}
trap 'notify "AFFiNE update check stopped" "See Settings > About > AFFiNE updates"' ERR

# The line chosen in Settings > About > AFFiNE updates (stable or beta).
channel=$(cat .atlas-sync/channel 2>/dev/null || true)
[[ $channel == beta ]] || channel=stable
ATLAS_SYNC_CHANNEL=${ATLAS_SYNC_CHANNEL:-$channel} ATLAS_SYNC_SKIP_CHECKED=1 tools/atlas/upstream-sync.sh dry-run
trap - ERR

offer=.atlas-sync/offer.json
[[ -f $offer ]] || exit 0
tag=$(node -p "require('./$offer').tag")
# Tell the user once per AFFiNE release.
[[ $(cat .atlas-sync/notified-tag 2>/dev/null) != "$tag" ]] || exit 0
echo "$tag" > .atlas-sync/notified-tag
notify "AFFiNE $tag is available" \
  'It passed every check. Open Atlas Wiki > Settings > About > AFFiNE updates to update, or choose Not now.'
