#!/usr/bin/env bash
# Regenerate PWA icon set + OG image from the SVG sources in public/icons/.
# Requires: rsvg-convert (brew install librsvg). Run after editing any *.svg
# source; commit the regenerated PNGs.
set -euo pipefail
cd "$(dirname "$0")/.."
ICONS=public/icons

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "rsvg-convert not found — install with: brew install librsvg" >&2
  exit 1
fi

rsvg-convert -w 192  -h 192  "$ICONS/icon.svg"             -o "$ICONS/icon-192.png"
rsvg-convert -w 512  -h 512  "$ICONS/icon.svg"             -o "$ICONS/icon-512.png"
rsvg-convert -w 512  -h 512  "$ICONS/icon-maskable.svg"    -o "$ICONS/icon-maskable-512.png"
rsvg-convert -w 180  -h 180  "$ICONS/icon.svg"             -o "$ICONS/apple-touch-icon.png"
rsvg-convert -w 1200 -h 630  "$ICONS/icon-og.svg"          -o "$ICONS/opengraph.png"

echo "Regenerated:"
ls -1 "$ICONS"/*.png
