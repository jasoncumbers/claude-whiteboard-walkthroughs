#!/usr/bin/env bash
# Optional, once: installs Playwright and its headless WebKit for shoot.cjs, check.cjs and render.cjs.
# Installs into ${XDG_DATA_HOME:-~/.local/share}/whiteboard-walkthroughs, outside the skill folder, so updating or
# reinstalling the skill keeps it. Remove that folder to undo. Boards themselves need none of this.
set -euo pipefail
DEPS="${XDG_DATA_HOME:-$HOME/.local/share}/whiteboard-walkthroughs"
command -v npm >/dev/null || { echo "npm not found: install Node 18+ first (https://nodejs.org)."; exit 1; }
mkdir -p "$DEPS"
cd "$DEPS"
[[ -f package.json ]] || printf '{ "name": "whiteboard-walkthroughs-deps", "private": true }\n' > package.json
npm install --no-fund --no-audit "playwright@^1.45.0"
npx --no-install playwright install webkit
echo "Ready: Playwright and WebKit are in $DEPS"
