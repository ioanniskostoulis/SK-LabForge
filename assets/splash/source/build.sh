#!/bin/sh
# Rebuilds the splash tiles (assets/splash/*.svg) from these sources.
# Needs TeX Live (lualatex) and Poppler (pdftocairo). Glyphs become paths, so the SVGs need no fonts.
set -e
cd "$(dirname "$0")"
out=$(mktemp -d)
for tile in text table; do
  lualatex -interaction=nonstopmode -halt-on-error -output-directory="$out" "$tile.tex" >/dev/null
  [ "$(pdfinfo "$out/$tile.pdf" | sed -n "s/^Pages: *//p")" = 1 ] || { echo "$tile.tex runs over one page" >&2; exit 1; }
  pdftocairo -svg "$out/$tile.pdf" "$out/$tile.svg"
  # Cairo wraps the drawing in SVG 1.2 <pageSet><page>, which browsers do not draw.
  sed -e "/^<\/*pageSet>$/d" -e "/^<\/*page>$/d" "$out/$tile.svg" > "../$tile.svg"
done
rm -rf "$out"
