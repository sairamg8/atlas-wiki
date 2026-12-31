#!/usr/bin/env bash
# The simulated Drive patch belongs only in a disposable Actions checkout.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $PWD == "$GITHUB_WORKSPACE" ]]
list=$(bash tools/atlas/sweep-rows.sh "$1")
mapfile -t rows <<<"$list"
work=$(mktemp -d "$RUNNER_TEMP/atlas.XXXXXXXX")
tar -xzf docs/atlas/sweep/sweep-tools.tar.gz -C "$work"
tools=$work/sweep-tools
git apply "$tools/app-patch/sim.patch"
cp -R "$tools/app-patch/sim" packages/frontend/apps/web/src/
# The archived scripts refer to the previous runner's checkout and Chromium.
sed -i "s|'/home/user/atlas-affine/package.json'|process.env.GITHUB_WORKSPACE + '/package.json'|; s|executablePath: '/opt/pw-browsers/chromium', ||g" "$tools/scripts/lib.mjs"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=*.googleapis.com' \
  -keyout "$tools/scripts/key.pem" -out "$tools/scripts/cert.pem" 2>"$work/cert.log"

DEV_NO_LIVE_RELOAD=1 yarn affine @affine/web dev >"$work/dev.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
if ! curl -fsS --retry 90 --retry-delay 2 --retry-connrefused --max-time 150 \
  http://localhost:8080/ -o /dev/null; then
  tail -80 "$work/dev.log"
  exit 1
fi

patch --batch -d "$tools/scripts" -p1 < tools/atlas/sweep-fixtures.patch
cp tools/atlas/sweep-*.mjs "$tools/scripts/"
cd "$tools/scripts"
failed=0
# The archived scripts log failed assertions but exit successfully.
run_row() {
  local id=$1 engine=$2 log=$work/$1.log
  shift 2
  echo "::group::$id"
  if ! timeout 360 env "$@" node "$engine.mjs" 2>&1 | tee "$log" ||
     grep -q '^FAIL ' "$log" || ! grep -q "^PASS $id " "$log"; then
    echo "::error::$id failed or produced no results"
    failed=1
  fi
  echo "::endgroup::"
}

for line in "${rows[@]}"; do
  read -ra row <<<"$line"
  run_row "${row[@]:1}"
  [[ ${row[1]} != DO18 ]] || grep -q '^PASS DO18 Two' "$work/DO18.log" || failed=1
done
exit "$failed"
