#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TCM_ROOT="${TCM_ROOT:-$ROOT_DIR/clinic}"
if [[ ! -d "$TCM_ROOT/frontend" ]]; then
  TCM_ROOT="$ROOT_DIR/../倪海厦经方中医辨证系统"
fi
TOWN_BASE_PATH="${TOWN_BASE_PATH:-/town/}"
CLINIC_BASE_PATH="${CLINIC_BASE_PATH:-/clinic/}"
CONVEX_URL="${VITE_CONVEX_URL:?VITE_CONVEX_URL is required, for example https://convex.example.com}"

# 静态页生成器在 npm run build 中运行，必须在构建开始前指向公开 API。
CITY_PAGES_SITE="${CITY_PAGES_SITE:-https://healgardens.com}"
CITY_PAGES_SITE="${CITY_PAGES_SITE%/}"
export CITY_PAGES_SITE
export CITY_PAGES_API="${CITY_PAGES_API:-$CITY_PAGES_SITE/api}"
export CITY_PAGES_REQUIRE_KNOWLEDGE="${CITY_PAGES_REQUIRE_KNOWLEDGE:-true}"

echo "[0/2] compiling only human-approved food-medicinal cards"
python3 "$ROOT_DIR/knowledge/scripts/build_food_medicinal_cards.py"
python3 "$ROOT_DIR/knowledge/scripts/build_town_builtin_knowledge_cards.py"

echo "[1/2] building AI Town at ${TOWN_BASE_PATH}"
(cd "$ROOT_DIR/ai-town" && \
  npm run test:knowledge-pages && \
  VITE_BASE_PATH="$TOWN_BASE_PATH" \
  VITE_CONVEX_URL="$CONVEX_URL" \
  VITE_CLINIC_URL="${VITE_CLINIC_URL:-/clinic}" \
  VITE_TCM_API_URL="${VITE_TCM_API_URL:-/api}" \
  npm run build)
(cd "$ROOT_DIR/ai-town" && node scripts/verify-dist-assets.mjs)

# 可选：Cloudflare Web Analytics 打点（在 Cloudflare 控制台开通后填入 token）
export CF_WEB_ANALYTICS_TOKEN="${CF_WEB_ANALYTICS_TOKEN:-}"
# 可选：自托管 Plausible 打点（须与 Plausible 实例中登记的站点名一致）
export PLAUSIBLE_DOMAIN="${PLAUSIBLE_DOMAIN:-}"

echo "[2/2] building TCM clinic at ${CLINIC_BASE_PATH}"
  (cd "$TCM_ROOT/frontend" && \
  VITE_BASE_PATH="$CLINIC_BASE_PATH" \
  VITE_TOWN_URL="${VITE_TOWN_URL:-/town}" \
  VITE_GOOGLE_CLIENT_ID="${VITE_GOOGLE_CLIENT_ID:-}" \
  npm run build)

echo "production artifacts ready"
echo "town:   $ROOT_DIR/ai-town/dist"
echo "clinic: $TCM_ROOT/frontend/dist"
