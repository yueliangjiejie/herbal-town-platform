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

# 与 GitHub Actions 的知识页发布门禁保持一致。未满足签核条件时，
# Worker 静态镜像也只能发布审核提示和项目自带的说明页。
gate_result="$(CITY_PAGES_DIST="$ROOT_DIR/ai-town/dist" node deployment/check-knowledge-release.mjs)"
echo "$gate_result"
gate_state="$(printf '%s' "$gate_result" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(!r.api_reachable?"unreachable":r.eligible?"eligible":"withdraw")})')"
case "$gate_state" in
  eligible) ;;
  withdraw) node deployment/withdraw-unapproved-knowledge-pages.mjs "$ROOT_DIR/ai-town/dist" ;;
  *) echo "[cloudflare] knowledge API unreachable; refusing to publish" >&2; exit 1 ;;
esac

echo "[cloudflare] assembling static assets"
rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR/town" "$OUTPUT_DIR/clinic"
cp -R "$ROOT_DIR/ai-town/dist/." "$OUTPUT_DIR/town/"
cp -R "$ROOT_DIR/clinic/frontend/dist/." "$OUTPUT_DIR/clinic/"

# wrangler.jsonc 的 assets 配置是 not_found_handling: "404-page"：Wrangler 要求
# 资源目录根下必须存在 404-page.html，缺失时 wrangler deploy 的静态资源校验
# 直接报错，构建命令再成功也过不了 Workers Builds 这一关。
# 这里生成镜像站自己的极简 404 页（noindex，不含价格或健康信息）。
cat > "$OUTPUT_DIR/404-page.html" <<'HTML'
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex">
    <title>页面未找到 · 本草纲目药膳小镇</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #14162a; color: #e7e9f3; font: 16px/1.85 -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
      main { text-align: center; padding: 32px 20px; }
      h1 { margin: 8px 0 12px; font-size: 26px; color: #ffe1a6; }
      a { color: #f5c164; }
    </style>
  </head>
  <body>
    <main>
      <p>404 · 页面未找到</p>
      <h1>本草纲目药膳小镇</h1>
      <p>您访问的地址在本站不存在。</p>
      <p><a href="/town/">返回小镇首页</a> · <a href="/clinic/">前往经方医馆</a></p>
    </main>
  </body>
</html>
HTML

for entry in "$OUTPUT_DIR/town/index.html" "$OUTPUT_DIR/clinic/index.html" "$OUTPUT_DIR/404-page.html"; do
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

echo "[cloudflare] static assets ready: $OUTPUT_DIR"
