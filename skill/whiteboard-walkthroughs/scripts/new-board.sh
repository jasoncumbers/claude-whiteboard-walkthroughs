#!/usr/bin/env bash
# Start a new board: copies the starter (or the example) plus the engine into a folder of its own.
#
#   scripts/new-board.sh ./whiteboards/<slug>            # the starter storyboard
#   scripts/new-board.sh ./whiteboards/<slug> --example  # the "How a website loads" example
#
# Then open <folder>/index.html in a browser. It never overwrites anything: if any file it would write
# (index.html, engine.js, cast.js) already exists in <folder>, it stops and copies nothing.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${1:-}"
if [[ -z "$DEST" ]]; then
  echo "usage: new-board.sh <folder> [--example]"
  exit 1
fi
PAGE="$HERE/template/index.html"
[[ "${2:-}" == "--example" ]] && PAGE="$HERE/example/index.html"
TAKEN=()
for f in index.html engine.js cast.js; do
  [[ -e "$DEST/$f" ]] && TAKEN+=("$DEST/$f")
done
if (( ${#TAKEN[@]} )); then
  echo "These already exist, so nothing was copied:"
  printf '  %s\n' "${TAKEN[@]}"
  echo "Pick a new folder, or move those files first."
  exit 1
fi
mkdir -p "$DEST"
cp "$PAGE" "$DEST/index.html"
cp "$HERE/template/engine.js" "$HERE/template/cast.js" "$DEST/"
echo "New board: $DEST/index.html"
