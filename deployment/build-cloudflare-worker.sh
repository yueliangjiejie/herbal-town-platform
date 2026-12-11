#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUTPUT_DIR="$ROOT_DIR/.cloudflare/dist"
cd "$ROOT_DIR"

# The Cloudflare mirror uses the same public Convex endpoint as the Caddy
# deployment. Allow an override for staging, but keep the connected build
# self-contained because Workers Builds may not have build variables enabled.
export VITE_CONVEX_URL="${VITE_CONVEX_URL:-https://convex.healgardens.com}"

echo "[cloudflare] building production frontends"
VITE_TOWN_URL="${VITE_TOWN_URL:-/town}"
export VITE_TOWN_URL

# 与 GitHub CI 的 build 作业（deploy-production.yml）保持一致。
#
# 静态页生成器在 CITY_PAGES_REQUIRE_KNOWLEDGE=true 时，要求构建期能访问生产 API
# 且拿到合格知识卡，否则直接抛错中断构建（generate-city-pages.mjs:247）。
# build-production.sh 自 #31 起把该变量默认成了 true，而 CI 那侧是显式传 false 才通过的，
# Workers Builds 走的是本脚本、没有覆盖，于是镜像站构建自 #31 起持续失败，
# 站点前端停留在 #30 的产物（healgardens.com/town 的 last-modified 可证）。
# 此处显式关闭硬门：API 不可达时生成器按内置种子降级，不中断构建。
export CITY_PAGES_REQUIRE_KNOWLEDGE="${CITY_PAGES_REQUIRE_KNOWLEDGE:-false}"

# Workers Builds does not discover package manifests nested in this monorepo.
# Install both frontend workspaces explicitly before the shared build script.
echo "[cloudflare] installing frontend dependencies"
(cd "$ROOT_DIR/ai-town" && npm ci --no-audit --no-fund)
(cd "$ROOT_DIR/clinic/frontend" && npm ci --no-audit --no-fund)
./deployment/build-production.sh

# 与 GitHub Actions 的知识页发布门禁保持一致。未满足签核条件或无法证实时，
# Worker 静态镜像也只能发布审核提示和项目自带的说明页，绝不发布未签核知识页。
# 该门禁在 Workers Builds 沙箱内不构成硬失败：探活脚本非零退出、输出缺失或无法解析
# 都按「未满足签核条件」降级（与上方 CITY_PAGES_REQUIRE_KNOWLEDGE 的降级口径一致），
# 统一走既有撤回路径只发布审核提示页；仅 eligible（API 可达且签核合格）原样放行。
gate_result="$(CITY_PAGES_DIST="$ROOT_DIR/ai-town/dist" node deployment/check-knowledge-release.mjs || true)"
echo "$gate_result"
gate_state="$(printf '%s' "$gate_result" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let r={};try{r=JSON.parse(s)}catch{};console.log(!r.api_reachable?"unreachable":r.eligible?"eligible":"withdraw")})' || true)"
case "$gate_state" in
  eligible) ;;
  withdraw)
    echo "[cloudflare] knowledge release gate: sign-off unmet; withdrawing unapproved knowledge pages" >&2
    node deployment/withdraw-unapproved-knowledge-pages.mjs "$ROOT_DIR/ai-town/dist" ;;
  *)
    echo "[cloudflare] knowledge API unreachable or gate output unreadable; publishing notice pages only" >&2
    node deployment/withdraw-unapproved-knowledge-pages.mjs "$ROOT_DIR/ai-town/dist" ;;
esac

echo "[cloudflare] assembling static assets"
rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR/town" "$OUTPUT_DIR/clinic"
cp -R "$ROOT_DIR/ai-town/dist/." "$OUTPUT_DIR/town/"
cp -R "$ROOT_DIR/clinic/frontend/dist/." "$OUTPUT_DIR/clinic/"

for entry in "$OUTPUT_DIR/town/index.html" "$OUTPUT_DIR/clinic/index.html"; do
  if [[ ! -s "$entry" ]]; then
    echo "[cloudflare] missing build entry: $entry" >&2
    exit 1
  fi
done

cat > "$OUTPUT_DIR/index.html" <<'HTML'
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta http-equiv="refresh" content="0;url=/town/">
    <title>本草纲目药膳小镇</title>
  </head>
  <body>
    <p><a href="/town/">进入本草纲目药膳小镇</a></p>
  </body>
</html>
HTML

# wrangler.jsonc 配置了 not_found_handling = "404-page"，Wrangler 在部署上传校验时要求
# assets 根目录（./.cloudflare/dist）存在 404.html。此前组装步骤只产出 town/、clinic/
# 与根入口页，从未产出 404.html，Workers Builds 会在构建全部通过后于上传一步失败。
# 这里补齐与 / 入口页同一风格的站内 404 页（meta refresh 回 /town/），并纳入产物检查。
cat > "$OUTPUT_DIR/404.html" <<'HTML'
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta http-equiv="refresh" content="3;url=/town/">
    <title>页面未找到 · 本草纲目药膳小镇</title>
  </head>
  <body>
    <p>页面不存在或已下线，正在返回<a href="/town/">本草纲目药膳小镇</a>…</p>
  </body>
</html>
HTML

for entry in "$OUTPUT_DIR/index.html" "$OUTPUT_DIR/404.html"; do
  if [[ ! -s "$entry" ]]; then
    echo "[cloudflare] missing build entry: $entry" >&2
    exit 1
  fi
done

echo "[cloudflare] static assets ready: $OUTPUT_DIR"
