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
static_source="$(cd "$(dirname "$0")/.." && pwd)/ai-town/public/knowledge"
for page in "$DIST/knowledge"/*/; do
  test -d "$page" || continue
  name="${page%/}"
  name="${name##*/}"
  if ! test -s "$static_source/$name/index.html" || ! cmp -s "$static_source/$name/index.html" "$page/index.html" || ! cmp -s "$static_source/$name/index.md" "$page/index.md"; then
    echo "refusing withdrawal sync: unexpected or modified knowledge page: $name" >&2
    exit 1
  fi
done
grep -q '审核中' "$DIST/knowledge/index.html"
target_town="$DEPLOY_ROOT/ai-town/dist"
target_knowledge="$DEPLOY_ROOT/ai-town/dist/knowledge"
ssh "$TARGET" "mkdir -p '$target_town/assets' '$target_knowledge'"
rsync -az "$DIST/index.html" "$DIST/index.html.br" "$DIST/index.html.gz" "$TARGET:$target_town/"
rsync -az "$DIST/assets/" "$TARGET:$target_town/assets/"
rsync -az --delete "$DIST/knowledge/" "$TARGET:$target_knowledge/"
rsync -az "$DIST"/index.md* "$TARGET:$DEPLOY_ROOT/ai-town/dist/"
# 源控静态页与站点级文件（entity/about/awards/compare/safety/canvas-town/skills/…）：
# 与签核状态无关，必须随撤回路径一起发布，否则这些页会永远停在历史上某次完整
# deploy 的版本 —— 改动等于不生效。清单见 deployment/static-town-paths.txt。
static_manifest="$(cd "$(dirname "$0")" && pwd)/static-town-paths.txt"
test -s "$static_manifest"
while IFS= read -r entry; do
  case "$entry" in ''|'#'*) continue ;; esac
  if [ "${entry%/}" != "$entry" ]; then
    test -d "$DIST/$entry"
    rsync -az --delete "$DIST/$entry" "$TARGET:$target_town/$entry"
  else
    test -s "$DIST/$entry"
    rsync -az "$DIST/$entry"* "$TARGET:$target_town/"
  fi
done < "$static_manifest"
entry_asset="$(sed -nE 's/.*src="([^" ]+\.js)".*/\1/p' "$DIST/index.html" | head -n 1)"
test -n "$entry_asset"
entry_asset_file="${entry_asset##*/}"
ssh "$TARGET" "test -s '$target_town/index.html' && test -s '$target_town/index.html.br' && test -s '$target_town/index.html.gz' && grep -Fq '$entry_asset' '$target_town/index.html' && test -s '$target_town/assets/$entry_asset_file' && test -s '$target_town/entity/index.html' && test -s '$target_town/founder/index.html' && test -s '$target_town/canvas-town/index.html' && test -s '$target_town/awards/notice/index.html' && test -s '$target_knowledge/method/index.html' && test ! -e '$target_knowledge/herb-gui-zhi' && test ! -e '$target_knowledge/herb-ginger-processing' && test ! -e '$target_knowledge/seasonal-autumn' && test ! -e '$target_knowledge/compatibility-eighteen' && test ! -e '$target_knowledge/classic-safety'"
echo "unsigned town knowledge pages withdrawn; town shell, static pages and assets deployed"
