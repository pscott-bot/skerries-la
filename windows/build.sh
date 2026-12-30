#!/bin/sh
# Packs the current clocks and the installer into a zip to copy to a Windows PC.
set -eu
cd "$(dirname "$0")"
v=$(sed -n 's#.*src="\(v[0-9]*\)/script\.js".*#\1#p' ../index.html)
name=skerries-la-screensaver
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir -p "$work/$name/clocks"
cp ../index.html "$work/$name/clocks/"; cp -R "../$v" "$work/$name/clocks/"
for f in Clocks.cs install.cmd uninstall.cmd README.txt; do sed 's/$/\r/' "$f" > "$work/$name/$f"; done   # Windows line endings
rm -f "$name.zip"; out=$PWD
(cd "$work" && zip -qrX "$out/$name.zip" "$name")
echo "Made windows/$name.zip from $v"
