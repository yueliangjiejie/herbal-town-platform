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

# Workers Builds does not discover package manifests nested in this monorepo.
# Install both frontend workspaces explicitly before the shared build script.
echo "[cloudflare] installing frontend dependencies"
(cd "$ROOT_DIR/ai-town" && npm ci --no-audit --no-fund)
(cd "$ROOT_DIR/clinic/frontend" && npm ci --no-audit --no-fund)

# 与生产流水线保持一致：deploy-production.yml 用 CITY_PAGES_REQUIRE_KNOWLEDGE=false
# 运行同一个 build-production.sh。Workers 镜像是同一份静态产物的镜像，若在此处保持
# 默认 true，则镜像部署会被"线上知识卡 API 可达 + 至少一张人工签核卡"绑死——
# 而公开知识库当前处于零张已签核卡的状态，每次部署都会确定性失败。
# 签核仍在发版上游把关；此处只放宽"无卡可发即失败"这一构建期硬门禁。
export CITY_PAGES_REQUIRE_KNOWLEDGE="${CITY_PAGES_REQUIRE_KNOWLEDGE:-false}"
./deployment/build-production.sh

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

echo "[cloudflare] static assets ready: $OUTPUT_DIR"
