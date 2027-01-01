#!/usr/bin/env bash
# Exercise the release gate with Git commits and stubbed GitHub job results.
set -euo pipefail
script="$PWD/tools/atlas/verified-run.sh"
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
cd "$dir"
git init -qb main
git config user.name "Atlas test"
git config user.email test@localhost
git commit -qm base --allow-empty
git switch -qc topic
echo tested > app
git add app
git commit -qm topic
git switch -q main
git merge --no-ff -qm merge topic
export GITHUB_SHA GITHUB_REPOSITORY=example/atlas
GITHUB_SHA=$(git rev-parse HEAD)
cat > gh <<'STUB'
#!/usr/bin/env bash
set -eu
case "$2" in
  */runs\?*)
    if [[ "$2" == *event=pull_request* ]]; then
      [[ "$2" == *"head_sha=$(git rev-parse HEAD^2)&"* ]] || exit 1
    fi
    echo 42 ;;
  */runs/42/jobs\?*) cat jobs ;;
  *) exit 1 ;;
esac
STUB
chmod +x gh
export PATH="$dir:$PATH"
jq -n '{jobs: (["Release fixtures","Types and lint","Desktop, reminders, editor",
  "Android alarms","Mobile Rust library",
  "Browser sweep (1)","Browser sweep (2)","Browser sweep (3)","Browser sweep (4)","Browser sweep (5)",
  "Browser sweep (6)","Browser sweep (7)","Browser sweep (8)","Browser sweep (9)","Browser sweep (10)",
  "Unit tests (1)","Unit tests (2)","Unit tests (3)","Windows / installer"] |
  map({name: ., conclusion:"success", steps:[]}))} |
  .jobs[0].steps = [{name:"PR head matches tested tree",conclusion:"success"}]' > complete
reject() {
  if bash "$script" pull_request; then
    echo "Unexpected reuse of $1" >&2
    exit 1
  fi
}
cp complete jobs
bash "$script" pull_request
jq '.jobs[0].steps = []' complete > jobs
reject "unverified tree"
bash "$script" push
jq 'del(.jobs[1])' complete > jobs
reject "incomplete suite"
jq '.jobs[1].conclusion = "failure"' complete > jobs
reject "failed check"
cp complete jobs
echo changed > app
git commit -qam changed --amend
GITHUB_SHA=$(git rev-parse HEAD)
reject "different merge tree"
