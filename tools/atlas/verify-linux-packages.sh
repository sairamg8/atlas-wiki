#!/usr/bin/env bash
# Builds the AppImage and the tar.gz around a tiny app, installs them and starts
# them for real, also through a restart. It changes /opt and the kernel settings
# of the computer, so it only runs on a disposable runner.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${RUNNER_TEMP:?Requires a disposable runner}"
[ "${RUNNER_ENVIRONMENT:-}" = github-hosted ] || { echo 'Requires a GitHub-hosted runner' >&2; exit 1; }

sandbox() { sudo sysctl -q -w kernel.apparmor_restrict_unprivileged_userns="$1"; }
# Starts it like a person, and waits for the second start that it asks for.
starts_twice() {
  rm -f "$CHECK_LOG"
  timeout 60 "$@" one 'two words'
  for _ in {1..60}; do
    [ "$(wc -l < "$CHECK_LOG")" -ge 2 ] && break
    sleep 1
  done
  diff <(printf '%s\n' '["one","two words"]' '["one","two words"]') "$CHECK_LOG"
}
# Exercise failure paths with a small copy and no root permissions.
check_installer() {
  local src=$work/source root=$work/dest
  local app=$work/dest/opt/atlas-wiki
  local launcher=$work/dest/usr/local/share/applications/atlas-wiki.desktop
  mkdir "$src" "$work/bin"
  cp packages/frontend/apps/electron/resources/linux/{install.sh,atlas-wiki.desktop} "$src"
  touch "$src"/{AtlasWiki,chrome-sandbox,atlas-wiki.png}
  if DESTDIR=relative "$src/install.sh"; then exit 1; fi
  DESTDIR="$root" "$src/install.sh"
  touch "$app/previous"
  # Fail the move into place after the old version has been moved aside.
  cat > "$work/bin/mv" <<'SH'
#!/bin/sh
case "$2" in */new) exit 1 ;; esac
exec /usr/bin/mv "$@"
SH
  chmod +x "$work/bin/mv"
  if PATH="$work/bin:$PATH" DESTDIR="$root" "$src/install.sh"; then exit 1; fi
  test -f "$app/previous"
  test -z "$(find "$root/opt" -name '.atlas-wiki.*')"
  echo unrelated > "$launcher"
  if DESTDIR="$root" "$src/install.sh" --uninstall; then exit 1; fi
  grep -Fxq unrelated "$launcher"
  test -f "$app/previous"
  ln -sf /missing "$root/usr/local/bin/atlas-wiki"
  rm "$launcher"
  if DESTDIR="$root" "$src/install.sh"; then exit 1; fi
  test "$(readlink "$root/usr/local/bin/atlas-wiki")" = /missing
}
checks() {
  check_installer
  original=$(sysctl -n kernel.apparmor_restrict_unprivileged_userns)
  trap 'sandbox "$original"' EXIT
  sandbox 0
  starts_twice "$work/out/$name.AppImage"
  # Ubuntu as it comes: no window, but the reason and the way out.
  sandbox 1
  rm -f "$CHECK_LOG"
  # Keep desktop dialogs from waiting for input on the hidden screen.
  ln -s /usr/bin/true "$work/bin/zenity"
  code=0
  PATH="$work/bin:$PATH" timeout 60 "$work/out/$name.AppImage" 2> "$work/reason" || code=$?
  case "$code" in 132|133|134) ;; *) cat "$work/reason" >&2; exit 1 ;; esac
  grep -F 'Install the .deb or the .tar.gz instead' "$work/reason"
  test ! -e "$CHECK_LOG"

  # The installed app has its sandbox there too, whatever umask unpacked it.
  (umask 077; tar -C "$work" -xzf "$work/out/$name.tar.gz")
  if "$work/$name/install.sh"; then exit 1; fi
  test ! -e /usr/local/bin/atlas-wiki && test ! -L /usr/local/bin/atlas-wiki || exit 1
  sudo touch /usr/local/bin/atlas-wiki
  if sudo "$work/$name/install.sh"; then exit 1; fi
  sudo rm /usr/local/bin/atlas-wiki
  # The second time from the installed folder itself.
  for from in "$work/$name" /opt/atlas-wiki; do
    sudo "$from/install.sh"
    test "$(stat -c '%u:%g:%a' /opt/atlas-wiki/chrome-sandbox)" = 0:0:4755
    starts_twice atlas-wiki
  done
  desktop-file-validate /usr/local/share/applications/atlas-wiki.desktop
  grep -Fx 'Exec=/opt/atlas-wiki/AtlasWiki %U' /usr/local/share/applications/atlas-wiki.desktop
  sudo /opt/atlas-wiki/install.sh --uninstall
  left=$(find /opt /usr/local/bin /usr/local/share/applications -maxdepth 1 -name '*atlas-wiki*')
  test -z "$left"
}
if [ "${1:-}" = --checks ]; then
  checks
  exit
fi

work=$(mktemp -d "$RUNNER_TEMP/linux.XXXXXX")
trap 'rm -rf -- "$work"' EXIT
name=Atlas-Wiki-1.0.0-linux-x64
export work name CHECK_LOG=$work/started
mkdir "$work/out"
# Electron itself with the restart of Atlas, which every start but the last one asks for.
cp -R node_modules/electron/dist "$work/app"
mv "$work/app/electron" "$work/app/AtlasWiki"
mkdir "$work/app/resources/app"
node_modules/.bin/esbuild packages/frontend/apps/electron/src/main/relaunch.ts --bundle \
  --platform=node --external:electron --outfile="$work/app/resources/app/relaunch.js" --log-level=warning
echo '{"name":"check","version":"1.0.0","main":"main.js"}' > "$work/app/resources/app/package.json"
cat > "$work/app/resources/app/main.js" <<'JS'
const { appendFileSync, readFileSync } = require('node:fs');
const { app, BrowserWindow } = require('electron');
const { relaunch } = require('./relaunch.js');
app.enableSandbox();
// Like Atlas: a start that comes too early gives up.
if (!app.requestSingleInstanceLock()) process.exit(1);
app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false });
  await window.loadURL('data:text/html,ready');
  const log = process.env.CHECK_LOG;
  appendFileSync(log, `${JSON.stringify(process.argv.slice(1))}\n`);
  if (readFileSync(log, 'utf8').split('\n').length === 2) relaunch();
  app.quit();
});
JS
chmod 700 "$work/app"
bash tools/atlas/linux-packages.sh "$work/app" 1.0.0 "$work/out"
ls -la "$work/out"
xvfb-run -a bash tools/atlas/verify-linux-packages.sh --checks
echo 'The AppImage and the tar.gz install, start and start again'
