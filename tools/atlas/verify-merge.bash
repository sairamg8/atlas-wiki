# Sourced inside verify-pipeline.sh’s disposable Git fixture only: checks,
# conflicts, removed areas, protected files and names.
: "${fixture:?}"
[[ $PWD == "$fixture" ]] || exit 1
echo 'local edit' >> shared.txt
if tools/atlas/upstream-sync.sh auto upstream-fixture; then exit 1; fi
test "$(tail -1 shared.txt)" = 'local edit'
echo 'local' > shared.txt
tools/atlas/upstream-sync.sh dry-run upstream-fixture
test "$(git rev-parse HEAD)" = "$base"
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
test "$(cat yarn.lock)" = 'both sides, by yarn'
test "$(cat Cargo.toml)" = "$(crates 0.5.2 ours)"
test ! -f packages/frontend/core/src/blocksuite/ai/test.ts
test ! -f packages/frontend/core/public/fonts/Satoshi-Regular.woff2
test ! -e blocksuite/docs-site
for file in "${manifests[@]}"; do grep -Fq '"version": "1.0.1"' "$file"; done
grep -Fq "\"affineVersion\": \"$(git rev-parse --short=12 upstream-fixture)\"" package.json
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
# A conflict in Cargo.toml still shows the removed crate on AFFiNE's side.
git switch -q native-upstream && git merge -q --no-edit upstream-fixture > /dev/null
git switch -q atlas
if tools/atlas/upstream-sync.sh auto native-upstream; then exit 1; fi
test "$(status 's.conflicts.join()')" = shared.txt
status s.message | grep -Fq 'Review conflicts'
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
status s.message | grep -Fq 'identity files: packages/frontend/apps/android/App/app/build.gradle'
# The files of the runs before are not shown as the reason.
test "$(status '[...s.conflicts, ...s.forbidden].length')" = 0
git switch -qc scripts atlas
printf '{\n  "version": "1.0.1",\n  "private": true,\n  "license": "AGPL-3.0-only",\n  "scripts": { "typecheck": "true" }\n}\n' > package.json
git commit -qam scripts && git switch -q atlas
if tools/atlas/upstream-sync.sh auto scripts; then exit 1; fi
status s.message | grep -Fq 'Review script typecheck in package.json'
# AFFiNE's generated files have spaces at line ends. Conflict markers do stop.
git switch -qc generated atlas
printf 'generated  \n\n' > generated.kt
git add generated.kt && git commit -qm generated && git switch -q atlas
tools/atlas/upstream-sync.sh dry-run generated
git switch -q generated && printf '<<<<<<< ours\n' >> generated.kt && git commit -qam marker
git switch -q atlas
if tools/atlas/upstream-sync.sh dry-run generated; then exit 1; fi
status s.message | grep -Fq 'Conflict markers'

# A library more in the Android build passes, with anything else it stops.
gradle=packages/frontend/apps/android/App/app/build.gradle
base=$(git rev-parse HEAD)
git switch -q identity
printf 'applicationId = "ours"\ndependencies {\n    implementation libs.one\n}\n' > $gradle
git commit -qam 'gradle of both' && git switch -q atlas && git checkout -q identity -- $gradle && git commit -qm 'gradle of both'
tools/atlas/upstream-sync.sh auto identity
git switch -q identity
sed -i 's/.*libs.one/&\n    androidTestImplementation libs.androidx.test.rules/' $gradle
git commit -qam library && git switch -q atlas
tools/atlas/upstream-sync.sh dry-run identity
git switch -q identity
sed -i 's/.*libs.one/&\n    apply from: "sign.gradle"/' $gradle
git commit -qam 'library and more' && git switch -q atlas
if tools/atlas/upstream-sync.sh dry-run identity; then exit 1; fi
status s.message | grep -Fq "identity files: $gradle"
git reset -q --hard "$base"

# Git can move a file of Atlas along when AFFiNE renames the folder around it.
git switch -qc moved delete-modify^
git rm -rq packages/frontend/core/src/blocksuite
git mv packages/frontend/core/src packages/frontend/core/src2
git commit -qm moved && git switch -q atlas
base=$(git rev-parse HEAD)
echo 'only in Atlas' > packages/frontend/core/src/ours.ts
git add packages/frontend/core/src/ours.ts && git commit -qm ours
git config merge.directoryRenames true
if tools/atlas/upstream-sync.sh auto moved; then exit 1; fi
status s.message | grep -Fq 'would change files of Atlas: packages/frontend/core/src/ours.ts'
grep -Fxq 'only in Atlas' packages/frontend/core/src/ours.ts
git config --unset merge.directoryRenames
git reset -q --hard "$base"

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
