#!/bin/bash
# SessionStart hook: install gstack (https://github.com/garrytan/gstack)
# so its skills (/ship, /qa, /review, ...) are available in Claude Code
# on the web sessions.
set -euo pipefail

# Only needed in the remote environment; local machines manage their own install.
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

GSTACK_DIR="$HOME/.claude/skills/gstack"

# Already installed and skills linked (cached container / resumed session).
if [ -d "$GSTACK_DIR" ] && [ -e "$HOME/.claude/skills/ship" ]; then
  echo "gstack already installed, skipping"
  exit 0
fi

if [ ! -d "$GSTACK_DIR" ]; then
  git clone --single-branch --depth 1 https://github.com/garrytan/gstack.git "$GSTACK_DIR"
fi

cd "$GSTACK_DIR"

# gstack's ./setup downloads a pinned Playwright Chromium build, but the
# remote network policy blocks cdn.playwright.dev. The environment ships a
# Chromium under $PLAYWRIGHT_BROWSERS_PATH, so map whatever build revision
# gstack's Playwright expects onto the pre-installed binaries.
bun install --frozen-lockfile 2>/dev/null || bun install
if [ -n "${PLAYWRIGHT_BROWSERS_PATH:-}" ] && [ -d "$PLAYWRIGHT_BROWSERS_PATH" ]; then
  # browsers.json is not in playwright-core's exports map; require it by path.
  CHROMIUM_REV=$(node -e "const b=require('$GSTACK_DIR/node_modules/playwright-core/browsers.json').browsers.find(x=>x.name==='chromium');process.stdout.write(b?b.revision:'')" 2>/dev/null || true)
  SHELL_REV=$(node -e "const b=require('$GSTACK_DIR/node_modules/playwright-core/browsers.json').browsers.find(x=>x.name==='chromium-headless-shell');process.stdout.write(b?b.revision:'')" 2>/dev/null || true)

  CHROME_BIN=$(find "$PLAYWRIGHT_BROWSERS_PATH" -maxdepth 3 -type f -name chrome -path '*chromium-*' | head -1)
  SHELL_BIN=$(find "$PLAYWRIGHT_BROWSERS_PATH" -maxdepth 3 -type f \( -name headless_shell -o -name chrome-headless-shell \) | head -1)

  if [ -n "$CHROMIUM_REV" ] && [ -n "$CHROME_BIN" ] && [ ! -e "$PLAYWRIGHT_BROWSERS_PATH/chromium-$CHROMIUM_REV" ]; then
    mkdir -p "$PLAYWRIGHT_BROWSERS_PATH/chromium-$CHROMIUM_REV/chrome-linux64"
    ln -sf "$CHROME_BIN" "$PLAYWRIGHT_BROWSERS_PATH/chromium-$CHROMIUM_REV/chrome-linux64/chrome"
    touch "$PLAYWRIGHT_BROWSERS_PATH/chromium-$CHROMIUM_REV/INSTALLATION_COMPLETE" \
          "$PLAYWRIGHT_BROWSERS_PATH/chromium-$CHROMIUM_REV/DEPENDENCIES_VALIDATED"
  fi
  if [ -n "$SHELL_REV" ] && [ -n "$SHELL_BIN" ] && [ ! -e "$PLAYWRIGHT_BROWSERS_PATH/chromium_headless_shell-$SHELL_REV" ]; then
    mkdir -p "$PLAYWRIGHT_BROWSERS_PATH/chromium_headless_shell-$SHELL_REV/chrome-headless-shell-linux64"
    ln -sf "$SHELL_BIN" "$PLAYWRIGHT_BROWSERS_PATH/chromium_headless_shell-$SHELL_REV/chrome-headless-shell-linux64/chrome-headless-shell"
    touch "$PLAYWRIGHT_BROWSERS_PATH/chromium_headless_shell-$SHELL_REV/INSTALLATION_COMPLETE" \
          "$PLAYWRIGHT_BROWSERS_PATH/chromium_headless_shell-$SHELL_REV/DEPENDENCIES_VALIDATED"
  fi
fi

./setup </dev/null
