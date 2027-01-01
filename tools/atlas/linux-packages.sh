#!/usr/bin/env bash
# Creates an AppImage and an installable tar.gz from the packaged Linux app.
#
#   tools/atlas/linux-packages.sh <folder of the packaged app> <version> <output folder>
set -euo pipefail
app=$(realpath "$1") version=$2 out=$(realpath "$3")
resources=$(realpath "$(dirname "$0")/../../packages/frontend/apps/electron/resources")
name=Atlas-Wiki-$version-linux-x64
# The program that opens an AppImage. One fixed release, so it cannot change unseen.
runtime=https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64
runtime_sha256=2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d

work=$(mktemp -d "$out/.linux-XXXXXX")
trap 'rm -rf -- "$work"' EXIT
dir=$work/$name
cp -R "$app" "$dir"
cp "$resources"/linux/{atlas-wiki.desktop,install.sh} "$dir"
cp "$resources/icons/icon_stable_512x512.png" "$dir/atlas-wiki.png"
# Only its owner may open the folder that the packager makes.
chmod -R u=rwX,go=rX "$dir"
tar -C "$work" --owner=0 --group=0 --numeric-owner --sort=name -czf "$out/$name.tar.gz" "$name"

# The same folder with a start script, in one file.
rm "$dir/install.sh"
cp "$resources/linux/AppRun" "$dir"
ln -s atlas-wiki.png "$dir/.DirIcon"
echo "X-AppImage-Version=$version" >> "$dir/atlas-wiki.desktop"
curl -fsSL --retry 3 -o "$work/runtime" "$runtime"
echo "$runtime_sha256  $work/runtime" | sha256sum -c --quiet
mksquashfs "$dir" "$work/app" -all-root -noappend -comp zstd -no-progress
cat "$work/runtime" "$work/app" > "$out/$name.AppImage"
chmod 755 "$out/$name.AppImage"
