#!/usr/bin/env bash
set -euo pipefail

# 生产部署验证脚本
# 用法: ./verify-deployment.sh <base-url>
# 示例: ./verify-deployment.sh https://herbal.example.com

BASE_URL="${1:?用法: $0 <base-url>}"
VERIFY_USERNAME="${DEPLOY_VERIFY_USERNAME:?请通过 DEPLOY_VERIFY_USERNAME 提供验收账号}"
VERIFY_PASSWORD="${DEPLOY_VERIFY_PASSWORD:?请通过 DEPLOY_VERIFY_PASSWORD 提供验收密码}"
VERIFY_WS_URL="${DEPLOY_VERIFY_WS_URL:?请通过 DEPLOY_VERIFY_WS_URL 提供完整 Convex sync URL}"
VERIFY_MODE="${DEPLOY_VERIFY_MODE:-production}"
PASS=0
FAIL=0

check() {
  local desc=$1 url=$2 expected=$3
  local status
  status=$(curl -s -o /dev/null -w '%{http_code}' "$url" 2>/dev/null || echo "000")
  if echo "$status" | grep -qE "^$expected"; then
    echo "  ✓ $desc — HTTP $status"
    PASS=$((PASS + 1))
  else
    echo "  ✗ $desc — HTTP $status (期望 $expected)"
    FAIL=$((FAIL + 1))
  fi
}

check_auth() {
  local desc=$1 url=$2 expected=$3
  local status
  status=$(curl -s -o /dev/null -w '%{http_code}' "$url" -H "Authorization: Bearer $TOKEN" 2>/dev/null || echo "000")
  if echo "$status" | grep -qE "^$expected"; then
    echo "  ✓ $desc — HTTP $status"
    PASS=$((PASS + 1))
  else
    echo "  ✗ $desc — HTTP $status (期望 $expected)"
    FAIL=$((FAIL + 1))
  fi
}

check_websocket() {
  local status
  status=$(curl --http1.1 --max-time 2 -sS -o /dev/null -w '%{http_code}' \
    -H 'Connection: Upgrade' \
    -H 'Upgrade: websocket' \
    -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
    -H 'Sec-WebSocket-Version: 13' \
    "$VERIFY_WS_URL" 2>/dev/null || true)
  if [ "$status" = "101" ]; then
    echo "  ✓ Convex WebSocket 升级 — HTTP 101"
    PASS=$((PASS + 1))
  else
    echo "  ✗ Convex WebSocket 升级 — HTTP ${status:-000} (期望 101)"
    FAIL=$((FAIL + 1))
  fi
}

echo "🔍 部署验证: $BASE_URL"
echo ""

if [ "$VERIFY_MODE" = "production" ] && [[ "$BASE_URL" != https://* ]]; then
  echo "  ✗ 生产验收必须使用 HTTPS URL"
  FAIL=$((FAIL + 1))
fi

# 1. 小镇入口
check "GET /town/ 重定向" "$BASE_URL/town" "308"
check "GET /town/ SPA" "$BASE_URL/town/" "200"
check "GET /town/ 静态资源不404" "$BASE_URL/town/favicon.ico" "200"

# 2. 医馆入口
check "GET /clinic/ 重定向" "$BASE_URL/clinic" "308"
check "GET /clinic/ SPA" "$BASE_URL/clinic/" "200"
check "GET /clinic/entry 深链刷新" "$BASE_URL/clinic/entry" "200"

# 3. API 健康检查
check "GET /health" "$BASE_URL/health" "200"

# 4. API 认证
TOKEN=$(curl -s -X POST "$BASE_URL/api/auth/login" \
  -H 'Content-Type: application/json' \
  --data "$(python3 -c 'import json,os; print(json.dumps({"username": os.environ["DEPLOY_VERIFY_USERNAME"], "password": os.environ["DEPLOY_VERIFY_PASSWORD"]}))')" 2>/dev/null | \
  python3 -c "import sys,json; print(json.load(sys.stdin).get('data',{}).get('token',''))" 2>/dev/null || echo "")

if [ -n "$TOKEN" ]; then
  echo "  ✓ API 登录成功"
  PASS=$((PASS + 1))

  # 5. 小镇 API
  check_auth "GET /api/town/scenes" "$BASE_URL/api/town/scenes" "200"
  check_auth "GET /api/town/tasks" "$BASE_URL/api/town/tasks" "200"
  check_auth "GET /api/town/city-presets" "$BASE_URL/api/town/city-presets" "200"

  # 6. 城市资产
  check_auth "GET /api/town/city-assets" "$BASE_URL/api/town/city-assets" "200"

  # 7. 一次性票据
  TICKET_RESP=$(curl -s -X POST "$BASE_URL/api/town/clinic-entry?scene_id=clinic" \
    -H "Authorization: Bearer $TOKEN" 2>/dev/null || echo "{}")
  TICKET_URL=$(echo "$TICKET_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('data',{}).get('url',''))" 2>/dev/null || echo "")

  if [ -n "$TICKET_URL" ]; then
    echo "  ✓ 一次性票据签发成功"
    PASS=$((PASS + 1))

    TICKET=$(echo "$TICKET_URL" | python3 -c "import sys; from urllib.parse import urlparse,parse_qs; print(parse_qs(urlparse(sys.stdin.read().strip()).query).get('ticket',[''])[0])" 2>/dev/null || echo "")

    if [ -n "$TICKET" ]; then
      CONSUME=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE_URL/api/town/clinic-entry/consume" \
        -H 'Content-Type: application/json' \
        -d "{\"ticket\":\"$TICKET\"}" 2>/dev/null || echo "000")
      if [ "$CONSUME" = "200" ]; then
        echo "  ✓ 票据消费成功"
        PASS=$((PASS + 1))
      else
        echo "  ✗ 票据消费失败 — HTTP $CONSUME"
        FAIL=$((FAIL + 1))
      fi

      # 重放应返回 410
      REPLAY=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE_URL/api/town/clinic-entry/consume" \
        -H 'Content-Type: application/json' \
        -d "{\"ticket\":\"$TICKET\"}" 2>/dev/null || echo "000")
      if [ "$REPLAY" = "410" ]; then
        echo "  ✓ 票据重放拦截 (410)"
        PASS=$((PASS + 1))
      else
        echo "  ✗ 票据重放未拦截 — HTTP $REPLAY (期望 410)"
        FAIL=$((FAIL + 1))
      fi
    fi
  else
    echo "  ✗ 一次性票据签发失败"
    FAIL=$((FAIL + 1))
  fi
else
  echo "  ✗ API 登录失败"
  FAIL=$((FAIL + 1))
fi

# 8. 安全 headers
echo ""
echo "📋 安全 Headers:"
HSTS=$(curl -sI "$BASE_URL/town/" 2>/dev/null | grep -i "strict-transport-security" | head -1 || echo "")
XFRAME=$(curl -sI "$BASE_URL/town/" 2>/dev/null | grep -i "x-frame-options" | head -1 || echo "")
if [ -n "$HSTS" ]; then echo "  ✓ HSTS 已设置"; PASS=$((PASS + 1)); else echo "  ✗ HSTS 缺失"; FAIL=$((FAIL + 1)); fi
if [ -n "$XFRAME" ]; then echo "  ✓ X-Frame-Options 已设置"; PASS=$((PASS + 1)); else echo "  ✗ X-Frame-Options 缺失"; FAIL=$((FAIL + 1)); fi

# 9. Convex WebSocket
check_websocket

# 10. 健康资料隔离
if [ -n "$TOKEN" ]; then
  HEALTH_CHECK=$(curl -s "$BASE_URL/api/town/scenes" \
    -H "Authorization: Bearer $TOKEN" 2>/dev/null | \
    python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS' if '不接收个人健康资料' in json.dumps(d.get('data'), ensure_ascii=False) else 'FAIL')" 2>/dev/null || echo "FAIL")
  if [ "$HEALTH_CHECK" = "PASS" ]; then
    echo "  ✓ 健康资料隔离声明存在"
    PASS=$((PASS + 1))
  else
    echo "  ✗ 健康资料隔离声明缺失"
    FAIL=$((FAIL + 1))
  fi
fi

# 11. 生产公网端口关闭
if [ "$VERIFY_MODE" = "production" ]; then
  PUBLIC_HOST=$(python3 -c 'import sys; from urllib.parse import urlparse; print(urlparse(sys.argv[1]).hostname or "")' "$BASE_URL")
  for port in 3000 5173 8000 3210; do
    if nc -z -w 2 "$PUBLIC_HOST" "$port" >/dev/null 2>&1; then
      echo "  ✗ 公网端口 $port 仍可连接"
      FAIL=$((FAIL + 1))
    else
      echo "  ✓ 公网端口 $port 未暴露"
      PASS=$((PASS + 1))
    fi
  done
else
  echo "  ℹ 本地等价验收不检查公网端口关闭"
fi

echo ""
echo "================================"
echo "  通过: $PASS  失败: $FAIL"
echo "================================"

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
