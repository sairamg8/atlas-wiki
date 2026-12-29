# Sourced inside verify-pipeline.sh’s disposable Git fixture only.
: "${fixture:?}"
[[ $PWD == "$fixture" ]] || exit 1
# Update: a failing build merges but does not publish, then the real one.
if FAIL_NPM='run release' tools/atlas/update-and-publish.sh; then exit 1; fi
test "$(status s.state)" = stopped
test ! -f releases/.published
# The daily check does not forget it. A build that is killed is reported too.
merged=$(git rev-parse HEAD)
git switch -qc unrelated-release
if tools/atlas/update-and-publish.sh --publish; then exit 1; fi
test ! -f releases/.published
status s.message | grep -Fq 'the checkout is not atlas'
git switch -q atlas
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
test "$(status s.state)" = up-to-date
HANG_NPM='run release' tools/atlas/update-and-publish.sh --publish & build=$!
for ((attempt=0; attempt<300; attempt++)); do
  [[ ! -f .atlas-sync/hangs ]] || break
  kill -0 "$build" || exit 1
  sleep 0.1
done
test -f .atlas-sync/hangs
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
# The merged version does not build. A fix on top of it can be published...
git reset -q --hard "$base"
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
if FAIL_NPM='run release' tools/atlas/update-and-publish.sh; then exit 1; fi
broken=$(git rev-parse HEAD)
git commit -q --allow-empty -m 'fix the build'
tools/atlas/update-and-publish.sh --publish
test "$(status s.state)" = promoted && test ! -f .atlas-sync/unpublished.json
# ...and so can another version that is chosen instead.
rm releases/.published
git reset -q --hard "$base"
ATLAS_SYNC_CHANNEL=stable tools/atlas/upstream-sync.sh dry-run
if FAIL_NPM='run release' tools/atlas/update-and-publish.sh; then exit 1; fi
test "$(git rev-parse HEAD^2)" = "$(git rev-parse "$broken^2")"
ATLAS_SYNC_PICKED=1 tools/atlas/upstream-sync.sh dry-run refs/upstream-tags/v0.28.0
test "$(offer '[o.tag, o.older].join()')" = v0.28.0,true
tools/atlas/update-and-publish.sh v0.28.0 "$(offer o.tip)"
test ! -f release-one.txt && test -f releases/.published
test "$(status 's.state + " " + s.tag')" = 'promoted v0.28.0'
test ! -f .atlas-sync/unpublished.json
rm releases/.published
