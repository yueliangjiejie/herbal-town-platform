#!/usr/bin/env bash
set -euo pipefail

# 生产部署验证脚本
# 用法: ./verify-deployment.sh <base-url>
# 示例: ./verify-deployment.sh https://herbal.example.com

BASE_URL="${1:?用法: $0 <base-url>}"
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

echo "🔍 部署验证: $BASE_URL"
echo ""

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
  -d '{"username":"admin","password":"123456"}' 2>/dev/null | \
  python3 -c "import sys,json; print(json.load(sys.stdin).get('data',{}).get('token',''))" 2>/dev/null || echo "")

if [ -n "$TOKEN" ]; then
  echo "  ✓ API 登录成功"
  PASS=$((PASS + 1))

  # 5. 小镇 API
  check "GET /api/town/scenes" "$BASE_URL/api/town/scenes" "200"
  check "GET /api/town/tasks" "$BASE_URL/api/town/tasks" "200"
  check "GET /api/town/city-presets" "$BASE_URL/api/town/city-presets" "200"

  # 6. 城市资产
  check "GET /api/town/city-assets" "$BASE_URL/api/town/city-assets" "200"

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

# 9. 健康资料隔离
if [ -n "$TOKEN" ]; then
  HEALTH_CHECK=$(curl -s "$BASE_URL/api/town/scenes" \
    -H "Authorization: Bearer $TOKEN" 2>/dev/null | \
    python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS' if '不接收个人健康资料' in d.get('data',{}).get('notice','') else 'FAIL')" 2>/dev/null || echo "FAIL")
  if [ "$HEALTH_CHECK" = "PASS" ]; then
    echo "  ✓ 健康资料隔离声明存在"
    PASS=$((PASS + 1))
  else
    echo "  ✗ 健康资料隔离声明缺失"
    FAIL=$((FAIL + 1))
  fi
fi

echo ""
echo "================================"
echo "  通过: $PASS  失败: $FAIL"
echo "================================"

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
