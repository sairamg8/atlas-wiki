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
# One commit with two names: the release is not a newer version than its last beta.
git update-ref refs/upstream-tags/v0.29.0 refs/upstream-tags/v0.29.0-beta.1
git update-ref -d refs/upstream-tags/v0.29.0-beta.2
tools/atlas/upstream-sync.sh versions
test "$(versions '[v.current, ...v.versions.map(x => x.tag)].join()')" = \
  v0.29.0,v0.30.0,v0.28.1,v0.28.0
git update-ref refs/upstream-tags/v0.29.0-beta.2 release~2
git update-ref refs/upstream-tags/v0.29.0 release^
# The look fetches. What git cleans up after that must not keep the lock.
git init -q --bare "$fixture/.atlas-sync/bare.git"
git push -q "$fixture/.atlas-sync/bare.git" release^{commit}:refs/tags/v0.31.0
git remote add upstream https://github.com/toeverything/AFFiNE.git
git config url."$fixture/.atlas-sync/bare.git".insteadOf https://github.com/toeverything/AFFiNE.git
real=$(command -v git)
cat > "$fixture/bin/git" <<STUB
#!/bin/sh
case "\$*" in
  'remote get-url upstream') echo https://github.com/toeverything/AFFiNE.git ;;
  *' fetch '*) sleep 20 >/dev/null 2>&1 & exec $real "\$@" ;;
  *) exec $real "\$@" ;;
esac
STUB
chmod +x "$fixture/bin/git"
ATLAS_SYNC_NO_FETCH=0 tools/atlas/upstream-sync.sh versions
rm "$fixture/bin/git" && hash -r
test "$(versions 'v.versions[0].tag')" = v0.31.0
flock -n .atlas-sync/sync.lock true
git update-ref -d refs/upstream-tags/v0.31.0

# Downgrade: v0.28.1 passes, is offered, and is merged only after the approval.
pick v0.28.1
test "$(offer '[o.tag, o.from, o.older, o.oneWay].join()')" = v0.28.1,v0.29.0-beta.1,true,false
# A power cut left two scratch copies. The next run removes them.
git worktree add -q --detach .atlas-sync/check.powercut/tree
git worktree lock .atlas-sync/check.powercut/tree
mkdir -p .atlas-sync/check.halfmade/tree
pick v0.28.1
test -z "$(ls -d .atlas-sync/check.* 2>/dev/null)"
test "$(git worktree list --porcelain | grep -c '^worktree ')" = 1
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
grep -Fq '"affineVersion": "0.29.0-beta.1"' package.json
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

# Atlas has a canary commit after v0.30.0: that version is a step back.
git switch -q release && echo canary > canary.txt
git add . && git commit -qm canary && git switch -q atlas
tools/atlas/upstream-sync.sh auto release
test "$(versions 'v.versions[0].tag + v.versions[0].older')" = v0.30.0true
pick v0.30.0
test "$(offer '[o.tag, o.older].join()')" = v0.30.0,true
