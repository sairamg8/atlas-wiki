# Sourced inside verify-pipeline.sh’s disposable Git fixture only: the version
# picker in Settings.
: "${fixture:?}"
[[ $PWD == "$fixture" ]] || exit 1
tools/atlas/upstream-sync.sh auto upstream-fixture
git switch -qc release upstream-fixture
git update-ref refs/upstream-tags/v0.28.0 HEAD
echo one > release-one.txt
git add release-one.txt && git commit -qm 'upstream 0.28.1'
git update-ref refs/upstream-tags/v0.28.1 HEAD
echo two > release-two.txt
git add release-two.txt && git commit -qm 'upstream 0.29.0 beta'
git update-ref refs/upstream-tags/v0.29.0-beta.1 HEAD
git switch -q atlas
ATLAS_SYNC_CHANNEL=beta tools/atlas/upstream-sync.sh auto
versions() { node -p "const v=require('./.atlas-sync/versions.json'); $1"; }
pick() { ATLAS_SYNC_PICKED=1 tools/atlas/upstream-sync.sh dry-run "refs/upstream-tags/$1"; }
database=$(tail -1 tools/atlas/database-paths.txt)

# AFFiNE v0.29.0-beta.2 changes the database, v0.29.0 a file that Atlas changed too.
git switch -q release
mkdir -p "${database%/*}"
echo 'schema 2' > "$database"
git add . && git commit -qm 'upstream 0.29.0 beta 2'
git update-ref refs/upstream-tags/v0.29.0-beta.2 HEAD
echo 'upstream 2' > shared.txt
git add . && git commit -qm 'upstream 0.29.0'
git update-ref refs/upstream-tags/v0.29.0 HEAD
echo three > release-three.txt
echo 'upstream 3' > shared.txt
git add . && git commit -qm 'upstream 0.30.0'
git update-ref refs/upstream-tags/v0.30.0 HEAD
git switch -q atlas

# The look at app start lists the versions, newest first, and changes nothing else.
before=$(git rev-parse HEAD) seen=$(cat .atlas-sync/status.json)
tools/atlas/upstream-sync.sh versions
test "$(versions v.current)" = v0.29.0-beta.1
test "$(versions 'v.versions.map(x => x.tag + (x.older ? "-" : "+")).join()')" = \
  'v0.30.0+,v0.29.0+,v0.29.0-beta.2+,v0.28.1-,v0.28.0-'
test "$(cat .atlas-sync/status.json)" = "$seen"
test "$(git rev-parse HEAD)" = "$before"

# Downgrade: v0.28.1 passes, is offered, and is merged only after the approval.
pick v0.28.1
test "$(offer '[o.tag, o.from, o.older, o.oneWay].join()')" = v0.28.1,v0.29.0-beta.1,true,false
test "$(git rev-parse HEAD)" = "$before" && test -f release-two.txt
number=$(node -p 'require("./package.json").version')
rm -f releases/.published
tools/atlas/update-and-publish.sh v0.28.1 "$(git rev-parse refs/upstream-tags/v0.28.1)"
test -f releases/.published
test ! -f release-two.txt && test -f release-one.txt
test "$(cat shared.txt)" = local
test "$(versions v.current)" = v0.28.1
# No device installs a lower number, so the older AFFiNE gets a higher one.
test "$(printf '%s\n' "$number" "$(node -p 'require("./package.json").version')" | sort -V | tail -1)" != "$number"
# The followed line does not bring the newer beta back by itself.
echo beta > .atlas-sync/channel
for tag in v0.29.0-beta.2 v0.29.0 v0.30.0; do git update-ref -d "refs/upstream-tags/$tag"; done
ATLAS_SYNC_CHANNEL=beta tools/atlas/upstream-sync.sh dry-run | grep -Fq 'Atlas has v0.28.1'
test ! -f .atlas-sync/offer.json
echo stable > .atlas-sync/channel

# Upgrade again: everything that the downgrade removed comes back.
pick v0.29.0-beta.1
test "$(offer '[o.older, o.oneWay].join()')" = false,false
tools/atlas/upstream-sync.sh auto refs/upstream-tags/v0.29.0-beta.1
test -f release-two.txt
git update-ref refs/upstream-tags/v0.29.0-beta.2 release~2
git update-ref refs/upstream-tags/v0.29.0 release^
git update-ref refs/upstream-tags/v0.30.0 release

# The app has to say that there is no way back from another database.
pick v0.29.0-beta.2
test "$(offer '[o.older, o.oneWay].join()')" = false,true

# v0.29.0 needs a person for shared.txt.
if pick v0.29.0; then exit 1; fi
grep -Fxq shared.txt .atlas-sync/conflicts.txt
git merge -q --no-commit --no-ff refs/upstream-tags/v0.29.0 > /dev/null || true
echo 'local 2' > shared.txt
git add . && git commit -qm 'chore(atlas): merge checked AFFiNE v0.29.0'
test "$(cat "$database")" = 'schema 2'
# The older versions cannot read the new database: not listed, and refused.
tools/atlas/upstream-sync.sh versions
test "$(versions 'v.versions.map(x => x.tag).join()')" = v0.30.0,v0.29.0-beta.2
base=$(git rev-parse HEAD)
if pick v0.28.1; then exit 1; fi
status s.message | grep -Fq 'could not open your notes'
test "$(git rev-parse HEAD)" = "$base"

# v0.30.0 is solved by hand too. Going back uses the solution of last time.
git merge -q --no-commit --no-ff refs/upstream-tags/v0.30.0 > /dev/null || true
echo 'local 3' > shared.txt
git add . && git commit -qm 'chore(atlas): merge checked AFFiNE v0.30.0'
for step in 'v0.29.0 2' 'v0.30.0 3'; do
  tools/atlas/upstream-sync.sh auto "refs/upstream-tags/${step% *}"
  test "$(cat shared.txt)" = "local ${step#* }"
done
test -f release-three.txt
test -z "$(git status --porcelain)"
