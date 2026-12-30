#!/bin/sh
# Run before changing styles or scripts for a new release, then edit the files in the new folder.
# Browsers keep a page for up to 10 minutes, so each version has its own folder and the one
# before it stays published. That way an old page never loads new scripts.
set -eu
cd "$(dirname "$0")"
now=$(sed -n 's#.*src="v\([0-9]*\)/script\.js".*#\1#p' index.html)
[ -n "$now" ] && [ -d "v$now" ] || { echo "Can't find the current version in index.html" >&2; exit 1; }
if git diff --quiet HEAD -- index.html && [ -z "$(git status --porcelain "v$now")" ]; then :; else
  echo "v$now has unpublished changes, so keep working in it" >&2; exit 1
fi
next=$((now + 1))
cp -R "v$now" "v$next"
sed "s#\"v$now/#\"v$next/#g" index.html > index.tmp && mv index.tmp index.html
# Clear out anything older than the version that's live now.
for old in v[0-9]*; do [ "$old" = "v$now" ] || [ "$old" = "v$next" ] || rm -r "$old"; done
echo "Now edit v$next. v$now stays up for pages already open."
