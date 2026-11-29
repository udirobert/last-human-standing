#!/usr/bin/env bash
set -euo pipefail

# NIGHT SHIFT — Standalone Packager for GitHub Game Off 2026
# Builds the itch.io HTML5 zip and prepares an isolated git repository.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GAME_DIR="$ROOT_DIR/game-off"
STANDALONE_DIR="$ROOT_DIR/dist/night-shift"
ZIP_OUTPUT="$ROOT_DIR/dist/night-shift-itch.zip"
# The standalone repo is a release artifact, but its public history is still
# worth preserving. Fetch this canonical branch and parent each export to it;
# override only if the game is forked or moved.
STANDALONE_REMOTE="${NIGHT_SHIFT_STANDALONE_REMOTE:-https://github.com/udirobert/night-shift.git}"

echo "=== 1. Verifying Game Logic & Determinism ==="
node "$GAME_DIR/test-logic.mjs"

echo "=== 1a. Verifying the Deduction (tell classes, grounds, bot players) ==="
node "$GAME_DIR/test-deduction.mjs"

echo "=== 1b. Verifying Cold-Open Onboarding Flow ==="
node "$GAME_DIR/test-cold-open.mjs"

echo "=== 1c. Verifying the Spine (night audit, postmark-only judgment) ==="
node "$GAME_DIR/test-night.mjs"

echo "=== 1d. Verifying the Rebuilt Week (tray → 5 nights → finale) ==="
node "$GAME_DIR/test-week.mjs"

echo "=== 1e. Verifying the Belong Finale (3 endings, 12 seeds) ==="
node "$GAME_DIR/test-finale.mjs"

echo "=== 1f. Verifying Overtime Still Runs Its Days (spine trim) ==="
node "$GAME_DIR/test-overtime.mjs"

echo "=== 1g. Verifying Shipped Audio Assets, Provenance, and Wiring ==="
node "$ROOT_DIR/scripts/smoke-audio.mjs"

echo "=== 2. Building itch.io HTML5 Zip Archive ==="
mkdir -p "$ROOT_DIR/dist"
cd "$GAME_DIR"
rm -f "$ZIP_OUTPUT"
zip -r "$ZIP_OUTPUT" \
  index.html \
  style.css \
  game.js \
  score.js \
  logic.js \
  riddles.js \
  art \
  audio \
  cover-630x500.png \
  cover-630x500.svg \
  export-cover.html \
  export-cover-painted.html \
  README.md \
  LICENSE-CREDITS.txt

echo "Created itch.io upload package: $ZIP_OUTPUT ($(du -h "$ZIP_OUTPUT" | cut -f1))"

echo "=== 2b. Checking zip size budget (< 12MB) ==="
ZIP_BYTES=$(stat -f%z "$ZIP_OUTPUT")
ZIP_BUDGET=$((12 * 1024 * 1024))
if [ "$ZIP_BYTES" -gt "$ZIP_BUDGET" ]; then
  echo "FAIL — zip is $((ZIP_BYTES / 1024 / 1024))MB, over the 12MB budget (W6)."
  echo "Trim audio bitrates or art sizes before shipping."
  exit 1
fi
echo "OK — $((ZIP_BYTES / 1024 / 1024))MB ($ZIP_BYTES bytes), within budget."

echo "=== 3. Exporting Standalone GitHub Repository ==="
# preserve .git across re-exports — a fresh `git init` every run would
# sever the remote and make every push a forced overwrite
GIT_KEEP=""
if [ -d "$STANDALONE_DIR/.git" ]; then
  GIT_KEEP="$(mktemp -d)"
  mv "$STANDALONE_DIR/.git" "$GIT_KEEP/git"
fi
rm -rf "$STANDALONE_DIR"
mkdir -p "$STANDALONE_DIR"

cp -R "$GAME_DIR/"* "$STANDALONE_DIR/"

cat << 'EOF' > "$STANDALONE_DIR/.gitignore"
.DS_Store
*.log
node_modules/
EOF

cat << 'EOF' > "$STANDALONE_DIR/LICENSE"
MIT License

Copyright (c) 2026

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
EOF

if [ -n "$GIT_KEEP" ]; then
  mv "$GIT_KEEP/git" "$STANDALONE_DIR/.git"
  rm -rf "$GIT_KEEP"
  cd "$STANDALONE_DIR"
else
  cd "$STANDALONE_DIR"
  git init -b main
fi

# `dist/` is disposable, so the preserved export repository can disappear with
# it. Whether restoring that repository or starting fresh, make the remote's
# public main the parent of this snapshot when it exists. That keeps every
# release push a fast-forward instead of accumulating unrelated artifact
# histories that later demand a force-push.
if git ls-remote --exit-code "$STANDALONE_REMOTE" refs/heads/main >/dev/null 2>&1; then
  git fetch -q "$STANDALONE_REMOTE" main
  if git rev-parse --verify --quiet HEAD >/dev/null 2>&1; then
    if ! git merge-base --is-ancestor FETCH_HEAD HEAD 2>/dev/null; then
      echo "Remote main is outside the local export history; parenting this snapshot to it."
      git update-ref refs/heads/main FETCH_HEAD
    fi
  else
    git update-ref refs/heads/main FETCH_HEAD
  fi
else
  echo "No standalone remote main reachable; creating a fresh local export history."
fi

git add -A
if ! git diff --cached --quiet; then
  git commit -m "NIGHT SHIFT — GitHub Game Off 2026 submission"
else
  echo "Standalone repo already up to date."
fi

echo ""
echo "============================================================"
echo " Standalone repository prepared at:"
echo "   $STANDALONE_DIR"
echo ""
echo " Ready to push to GitHub:"
echo "   cd $STANDALONE_DIR"
echo "   git push $STANDALONE_REMOTE main:main"
echo ""
echo " Ready to upload to itch.io:"
echo "   $ZIP_OUTPUT"
echo "============================================================"
