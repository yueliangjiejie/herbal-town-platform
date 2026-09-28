#!/usr/bin/env bash
set -euo pipefail

TARGET="${DEPLOY_SSH_TARGET:?missing DEPLOY_SSH_TARGET}"
DEPLOY_ROOT="${DEPLOY_ROOT:?missing DEPLOY_ROOT}"
DIST="${DIST:-$(cd "$(dirname "$0")/.." && pwd)/ai-town/dist}"
case "$DEPLOY_ROOT" in /*) ;; *) echo "DEPLOY_ROOT must be absolute" >&2; exit 1 ;; esac

test -s "$DIST/index.html"
test -s "$DIST/index.html.br"
test -s "$DIST/index.html.gz"
test -d "$DIST/assets"
test -s "$DIST/knowledge/index.html"
if find "$DIST/knowledge" -mindepth 1 -maxdepth 1 -type d | read -r _; then
  echo "refusing withdrawal sync: knowledge artifact still contains card pages" >&2
  exit 1
fi
grep -q '审核中' "$DIST/knowledge/index.html"
target_town="$DEPLOY_ROOT/ai-town/dist"
target_knowledge="$DEPLOY_ROOT/ai-town/dist/knowledge"
ssh "$TARGET" "mkdir -p '$target_town/assets' '$target_knowledge'"
rsync -az "$DIST/index.html" "$DIST/index.html.br" "$DIST/index.html.gz" "$TARGET:$target_town/"
rsync -az "$DIST/assets/" "$TARGET:$target_town/assets/"
rsync -az --delete "$DIST/knowledge/" "$TARGET:$target_knowledge/"
rsync -az "$DIST/sitemap.xml" "$TARGET:$DEPLOY_ROOT/ai-town/dist/sitemap.xml"
rsync -az "$DIST/index.md" "$TARGET:$DEPLOY_ROOT/ai-town/dist/index.md"
entry_asset="$(sed -nE 's/.*src="([^" ]+\.js)".*/\1/p' "$DIST/index.html" | head -n 1)"
test -n "$entry_asset"
entry_asset_file="${entry_asset##*/}"
ssh "$TARGET" "test -s '$target_town/index.html' && test -s '$target_town/index.html.br' && test -s '$target_town/index.html.gz' && grep -Fq '$entry_asset' '$target_town/index.html' && test -s '$target_town/assets/$entry_asset_file' && test ! -e '$target_knowledge/herb-gui-zhi' && test ! -e '$target_knowledge/herb-ginger-processing' && test ! -e '$target_knowledge/seasonal-autumn' && test ! -e '$target_knowledge/compatibility-eighteen' && test ! -e '$target_knowledge/classic-safety'"
echo "unsigned town knowledge pages withdrawn; town shell and assets deployed"
