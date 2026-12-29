# Sourced inside verify-pipeline.sh’s disposable Git fixture only: AFFiNE lines,
# offers, update and publish, and a reverted version.
: "${fixture:?}"
[[ $PWD == "$fixture" ]] || exit 1
tools/atlas/upstream-sync.sh auto upstream-fixture

# Channels: stable takes the newest vX.Y.Z, beta also takes newer betas, and
# canary-style tags never count. A tag already in atlas is "up to date".
git switch -qc release upstream-fixture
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
# A check of another line, or of a ref by hand, leaves the followed offer alone.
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
# A commit after the check stops the update, and the user is told.
git commit -q --allow-empty -m later
printf '#!/bin/sh\necho "$*" >> .atlas-sync/notified\n' > "$fixture/bin/notify-send"
chmod +x "$fixture/bin/notify-send"
if ATLAS_NO_NOTIFY=0 tools/atlas/update-and-publish.sh v0.28.1 "$approved"; then exit 1; fi
grep -Fq 'AFFiNE v0.28.1 was not merged' .atlas-sync/notified
rm "$fixture/bin/notify-send"
# The panel says so too, and does not offer again what can no longer be merged.
test "$(status 's.state + " " + s.tag')" = 'stopped v0.28.1'
status s.message | grep -Fq 'atlas changed after AFFiNE v0.28.1 was checked'
test ! -f .atlas-sync/offer.json
git reset -q --hard "$base"
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
# On another branch the offer stays good.
git switch -qc elsewhere && git commit -q --allow-empty -m elsewhere
if tools/atlas/update-and-publish.sh v0.28.1 "$approved"; then exit 1; fi
status s.message | grep -Fq 'Switch to atlas'
test -f .atlas-sync/offer.json
git switch -q atlas
git update-ref refs/upstream-tags/v0.28.1 release
if tools/atlas/update-and-publish.sh v0.28.1 "$approved"; then exit 1; fi
test "$(git rev-parse HEAD)" = "$base"
test ! -f .atlas-sync/offer.json
test ! -f releases/.published
status s.message | grep -Fq 'changed after it was approved'
git update-ref refs/upstream-tags/v0.28.1 "$approved"
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
source "$repo/tools/atlas/verify-retry.bash"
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
