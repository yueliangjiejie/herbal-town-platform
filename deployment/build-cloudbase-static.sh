#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${CLOUDBASE_STATIC_OUT:-$ROOT_DIR/.cloudbase-static}"
CONVEX_URL="${VITE_CONVEX_URL:?VITE_CONVEX_URL is required}"

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR/town" "$OUT_DIR/clinic"

(cd "$ROOT_DIR/ai-town" && \
  VITE_BASE_PATH=/town/ \
  VITE_CONVEX_URL="$CONVEX_URL" \
  VITE_CLINIC_URL=/clinic \
  VITE_TCM_API_URL=/api \
  npm run build)
(cd "$ROOT_DIR/ai-town" && node scripts/verify-dist-assets.mjs)
cp -R "$ROOT_DIR/ai-town/dist/." "$OUT_DIR/town/"

(cd "$ROOT_DIR/clinic/frontend" && \
  VITE_BASE_PATH=/clinic/ \
  VITE_TOWN_URL=/town \
  npm run build)
cp -R "$ROOT_DIR/clinic/frontend/dist/." "$OUT_DIR/clinic/"

cat > "$OUT_DIR/index.html" <<'EOF'
<!doctype html>
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=/town/">
<title>本草药膳小镇</title>
<a href="/town/">进入本草药膳小镇</a>
EOF

echo "CloudBase static artifact: $OUT_DIR"
echo "Deploy with: tcb hosting deploy $OUT_DIR -e herbal-town-ai-d6gj6i1th9e7ceb01"
