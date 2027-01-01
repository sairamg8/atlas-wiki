#!/bin/sh
# Installs Atlas Wiki from this folder for everybody on this computer.
#
#   sudo ./install.sh              install it, or replace the installed version
#   sudo ./install.sh --uninstall  remove it. Notes and settings stay
set -eu
umask 022
root=${DESTDIR:-}
app=/opt/atlas-wiki
command=$root/usr/local/bin/atlas-wiki
launcher=$root/usr/local/share/applications/atlas-wiki.desktop

fail() {
  echo "install.sh: $1" >&2
  exit 1
}
# Makes atlas-wiki:// links and the menu entry known.
update_menu() {
  update-desktop-database "${launcher%/*}" 2>/dev/null || true
}

case "$root" in
  '') [ "$(id -u)" = 0 ] || fail 'Run it with sudo: sudo ./install.sh' ;;
  /*) ;;
  *) fail 'DESTDIR must be an absolute path.' ;;
esac
# Refuse unrelated files, including dangling links, before changing anything.
if [ -e "$root$app" ] || [ -L "$root$app" ]; then
  [ ! -L "$root$app" ] && [ -f "$root$app/AtlasWiki" ] && [ -f "$root$app/install.sh" ] ||
    fail "$root$app is not an Atlas Wiki installation. Move it away first."
fi
if [ -e "$command" ] || [ -L "$command" ]; then
  [ "$(readlink "$command")" = "$app/AtlasWiki" ] ||
    fail "$command is not from this script. Move it away first."
fi
if [ -e "$launcher" ] || [ -L "$launcher" ]; then
  [ ! -L "$launcher" ] && [ -f "$launcher" ] && grep -Fxq "Exec=$app/AtlasWiki %U" "$launcher" ||
    fail "$launcher is not from this script. Move it away first."
fi
case ${1:-} in
  '') ;;
  --uninstall)
    rm -rf "$root$app"
    rm -f "$command" "$launcher"
    update_menu
    echo 'Atlas Wiki is removed. Notes and settings are still in ~/.config.'
    exit
    ;;
  *) fail "Unknown option: $1" ;;
esac

[ ! -e "$root/usr/lib/atlas-wiki" ] ||
  fail 'Atlas Wiki is installed as an rpm or deb. Update that one, or remove it first.'
cd "$(dirname "$0")"
mkdir -p "$root${app%/*}" "${command%/*}" "${launcher%/*}"
# Keep the old installation until the complete replacement is in place.
stage=$(mktemp -d "$root${app%/*}/.atlas-wiki.XXXXXXXX")
cleanup() {
  if [ -d "$stage/old" ] && [ ! -e "$root$app" ]; then
    mv -T "$stage/old" "$root$app" || fail "Restore the previous version from $stage/old."
  fi
  rm -rf "$stage"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
cp -R . "$stage/new"
# A strict umask while unpacking can leave the program readable only by root.
chmod -R u=rwX,go=rX "$stage/new"
for file in AtlasWiki chrome-sandbox install.sh atlas-wiki.desktop atlas-wiki.png; do
  [ -f "$stage/new/$file" ] && [ ! -L "$stage/new/$file" ] ||
    fail "Invalid or missing $file. Unpack the archive again."
done
# The sandbox of Chromium needs this right on systems without user namespaces.
chmod 4755 "$stage/new/chrome-sandbox"
sed -e "s|^Exec=|Exec=$app/|" -e "s|^Icon=.*|Icon=$app/atlas-wiki.png|" \
  "$stage/new/atlas-wiki.desktop" > "$stage/launcher"
[ ! -e "$root$app" ] || mv -T "$root$app" "$stage/old"
mv -T "$stage/new" "$root$app"
ln -sfT "$app/AtlasWiki" "$command"
install -m 644 "$stage/launcher" "$launcher"
update_menu
echo 'Atlas Wiki is installed. Start it from the menu or with: atlas-wiki'
