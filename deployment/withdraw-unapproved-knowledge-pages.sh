#!/usr/bin/env bash
set -euo pipefail

TARGET="${DEPLOY_SSH_TARGET:?missing DEPLOY_SSH_TARGET}"
DEPLOY_ROOT="${DEPLOY_ROOT:?missing DEPLOY_ROOT}"
DIST="${DIST:-$(cd "$(dirname "$0")/.." && pwd)/ai-town/dist}"
case "$DEPLOY_ROOT" in /*) ;; *) echo "DEPLOY_ROOT must be absolute" >&2; exit 1 ;; esac

test -s "$DIST/knowledge/index.html"
if find "$DIST/knowledge" -mindepth 1 -maxdepth 1 -type d | read -r _; then
  echo "refusing withdrawal sync: knowledge artifact still contains card pages" >&2
  exit 1
fi
grep -q '审核中' "$DIST/knowledge/index.html"
target_knowledge="$DEPLOY_ROOT/ai-town/dist/knowledge"
ssh "$TARGET" "mkdir -p '$target_knowledge'"
rsync -az --delete "$DIST/knowledge/" "$TARGET:$target_knowledge/"
rsync -az "$DIST/sitemap.xml" "$TARGET:$DEPLOY_ROOT/ai-town/dist/sitemap.xml"
rsync -az "$DIST/index.md" "$TARGET:$DEPLOY_ROOT/ai-town/dist/index.md"
ssh "$TARGET" "test ! -e '$target_knowledge/herb-gui-zhi' && test ! -e '$target_knowledge/herb-ginger-processing' && test ! -e '$target_knowledge/seasonal-autumn' && test ! -e '$target_knowledge/compatibility-eighteen' && test ! -e '$target_knowledge/classic-safety'"
echo "unsigned town knowledge pages withdrawn; town SPA and other assets were untouched"
