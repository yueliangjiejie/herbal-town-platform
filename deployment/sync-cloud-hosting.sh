#!/usr/bin/env bash
# 云托管同步：构建小程序 web-view 专用的绝对地址版本（小镇 + 医馆），部署到微信云开发静态托管。
# 作用：推 main 后 healgardens.com 与 tcloudbaseapp.com 的实时小镇同步发版，小程序 web-view 永远拿到最新版。
#
# 认证（CI 注入）：TENCENT_CLOUD_SECRETID / TENCENT_CLOUD_SECRETKEY（cloudbase CLI 自动识别）
# 未配置凭证时安静跳过（exit 0），保证流水线在配置密钥前保持绿色。
# 本地验证构建：SKIP_DEPLOY=1 ./deployment/sync-cloud-hosting.sh
set -euo pipefail

CLOUD_HOST="${CLOUD_HOST:-herbal-town-ai-d6gj6i1th9e7ceb01-1466983805.tcloudbaseapp.com}"
TCB_ENV="${TCB_ENV:-herbal-town-ai-d6gj6i1th9e7ceb01}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

HAVE_CREDS=1
if [ -z "${TENCENT_CLOUD_SECRETID:-}" ] || [ -z "${TENCENT_CLOUD_SECRETKEY:-}" ]; then
  HAVE_CREDS=0
  if [ "${SKIP_DEPLOY:-0}" != "1" ]; then
    echo "[cloud-hosting] 未配置 TENCENT_CLOUD_SECRETID/KEY，跳过云托管同步（配置 GitHub Secrets 后自动生效）"
    exit 0
  fi
fi

echo "[cloud-hosting] 构建小镇（云托管绝对地址版）"
cd "$ROOT/ai-town"
rm -rf dist
VITE_BASE_PATH=/town/ \
VITE_CONVEX_URL=https://convex.healgardens.com \
VITE_TCM_API_URL=https://healgardens.com/api \
VITE_CLINIC_URL="https://$CLOUD_HOST/clinic/" \
npx vite build

echo "[cloud-hosting] 构建医馆（云托管绝对地址版）"
cd "$ROOT/clinic/frontend"
rm -rf dist
VITE_BASE_PATH=/clinic/ \
VITE_TCM_API_URL=https://healgardens.com/api \
VITE_TOWN_URL="https://$CLOUD_HOST/town/" \
npm run build

# 云托管无 SPA history 回退：为已知路由补 index.html 副本（深链直达用）
for r in login register town clinic entry home consultation diagnostics knowledge graph safety dashboard profile settings; do
  mkdir -p "dist/$r"
  cp dist/index.html "dist/$r/index.html"
done

if [ "$HAVE_CREDS" = "1" ] && [ "${SKIP_DEPLOY:-0}" != "1" ]; then
  echo "[cloud-hosting] 部署小镇到 /town/"
  npx -y -p @cloudbase/cli@latest cloudbase hosting deploy "$ROOT/ai-town/dist" town -e "$TCB_ENV"
  echo "[cloud-hosting] 部署医馆到 /clinic/"
  npx -y -p @cloudbase/cli@latest cloudbase hosting deploy "$ROOT/clinic/frontend/dist" clinic -e "$TCB_ENV"
  echo "[cloud-hosting] 同步完成：https://$CLOUD_HOST/town/"
else
  echo "[cloud-hosting] SKIP_DEPLOY=1 或无凭证：仅构建，未部署"
fi
