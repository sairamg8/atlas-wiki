#!/usr/bin/env bash
# The simulated Drive patch belongs only in a disposable Actions checkout.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $PWD == "$GITHUB_WORKSPACE" ]]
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

case "$1" in
  sync)
    for attempt in 1 2 3 4 5 6 7 8; do
      run_row DO18 eddata ROWS=./dorows3.mjs IDS=DO18 NOFULL=1 'ONLY=Restart|Two'
      grep -q '^PASS DO18 Two' "$work/DO18.log" || failed=1
    done
    for n in 1 2 3 10 11 12 13 28; do
      run_row "SY$n" "sy$n"
    done
    ;;
  habits)
    for id in HA1 HA2 HA3 HA4 HA6; do
      run_row "$id" alldata ROWS=./harows.mjs IDS="$id"
    done
    ;;
  todos)
    for id in TO10 TO12 TO21 TO28 TO33; do
      case $id in
        TO12) rows=torows ;;
        TO21) rows=torows3 ;;
        *) rows=torows2 ;;
      esac
      run_row "$id" todata ROWS="./$rows.mjs" IDS="$id"
    done
    ;;
  shell)
    run_row SH1 sweep-start-storage
    run_row SH6 sweep-workspace-dialog
    run_row SH6 sweep-switch
    run_row SH3 sweep-navigation
    run_row SH1 sweep-start
    run_row SH38 sweep-low-window
    run_row SH12 sweep-sidebar
    ;;
  screens)
    run_row HA9 sweep-screens
    run_row ED10 sweep-diagrams
    run_row ED29 sweep-shortcuts
    run_row CA26 sweep-canvas
    run_row CA8 sweep-canvas-menus
    run_row DO24 sweep-journals
    run_row HA5 sweep-year
    run_row DO8 alldata ROWS=./dorows.mjs IDS=DO8 COLS=Full
    ;;
  *) exit 2 ;;
esac
exit "$failed"
