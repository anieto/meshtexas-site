#!/bin/sh
# Copies Lasso's engine into the site, pinned to one commit of the Lasso repo.
#   scripts/sync-lasso.sh [path-to-lasso-checkout]   (default ../lasso)
# The page (src/pages/lasso/index.astro) and config (src/pages/lasso/config.json.ts)
# live here; everything copied is unmodified and must not be edited in place.
set -eu
SRC=${1:-../lasso}
DEST=public/lasso
[ -f "$SRC/public/js/app.js" ] || { echo "no Lasso checkout at $SRC" >&2; exit 1; }
if [ -n "$(git -C "$SRC" status --porcelain)" ]; then
  echo "Lasso checkout has uncommitted changes; commit first so the pin means something" >&2; exit 1
fi
COMMIT=$(git -C "$SRC" rev-parse HEAD)
SHORT=$(git -C "$SRC" rev-parse --short=10 HEAD)
rm -rf "$DEST/js" "$DEST/vendor" "$DEST/region-scopes" functions/_shared/lasso/upstream
mkdir -p "$DEST" functions/_shared/lasso/upstream
cp -R "$SRC/public/js" "$SRC/public/vendor" "$SRC/public/region-scopes" "$DEST/"
# A copy under v/<commit>/ that the page loads: a new sync is a new address,
# so a browser can never mix old and new scripts. /lasso/js stays for pages
# that were open before the sync.
# The last 3 are kept so a tab opened before a deploy can still lazy-load its
# own flash.js. Leaflet is left out: it loads from /lasso/vendor.
rm -rf "$DEST/v/$SHORT"; mkdir -p "$DEST/v/$SHORT/vendor"
cp -R "$SRC/public/js" "$DEST/v/$SHORT/"
cp -R "$SRC/public/vendor/dfu.js" "$SRC/public/vendor/dfu.LICENSE" "$SRC/public/vendor/esptool-js" "$DEST/v/$SHORT/vendor/"
touch "$DEST/v/ORDER"; grep -vx "$SHORT" "$DEST/v/ORDER" > "$DEST/v/ORDER.tmp" || true
printf '%s\n' "$SHORT" >> "$DEST/v/ORDER.tmp"; mv "$DEST/v/ORDER.tmp" "$DEST/v/ORDER"
for old in $(head -n -3 "$DEST/v/ORDER" 2>/dev/null || sed -e :a -e '$d;N;2,3ba' -e 'P;D' "$DEST/v/ORDER"); do rm -rf "$DEST/v/$old"; done
tail -n 3 "$DEST/v/ORDER" > "$DEST/v/ORDER.tmp"; mv "$DEST/v/ORDER.tmp" "$DEST/v/ORDER"
cp "$SRC/public/boards.json" "$SRC/public/bootloaders.json" "$DEST/"
cp "$SRC/src/releases.js" "$SRC/src/boards.js" functions/_shared/lasso/upstream/
cp "$SRC/public/js/sources.js" "$SRC/public/bootloaders.json" functions/_shared/lasso/upstream/
cp "$SRC/LICENSE" "$DEST/LICENSE"
printf '%s\n' "$COMMIT" > "$DEST/VERSION"
echo "Lasso $COMMIT copied to $DEST"
