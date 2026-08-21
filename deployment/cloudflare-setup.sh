#!/usr/bin/env bash

# Cloudflare 一次性配套设置：浏览器缓存策略 + 静态 SEO 页缓存规则
#
# 用法（在你自己的终端运行，token 不经过聊天记录/命令历史/仓库）：
#   ./deployment/cloudflare-setup.sh
# 脚本会提示输入 Cloudflare API Token（隐藏输入）。
#
# Token 创建：dash.cloudflare.com → 右上角头像 → My Profile → API Tokens
#   → Create Token → Custom token，权限勾选（Zone 资源选 healgardens.com）：
#   - Zone → Zone → Read
#   - Zone → Zone Settings → Edit
#   - Zone → Cache Rules → Edit
#   - Zone → Bot Management → Edit（仅在设置 CF_ENABLE_BOT_FIGHT_MODE=1 时需要）
#
# 完成后如不再需要，建议在控制台删除该 token。

set -euo pipefail

ZONE_NAME="${CF_ZONE_NAME:-healgardens.com}"
API="https://api.cloudflare.com/client/v4"
RULE_DESCRIPTION="herbal-town static SEO pages"
CANVAS_RULE_DESCRIPTION="herbal-town canvas static assets"
ASSET_RULE_DESCRIPTION="herbal-town frontend static assets"
SITEMAP_RULE_DESCRIPTION="herbal-town sitemap and robots"
WAF_RULE_DESCRIPTION="herbal-town block common scanner probes"

if [ ! -t 0 ]; then
  echo "错误：必须在交互式终端中运行本脚本。" >&2
  exit 1
fi

printf '请输入 Cloudflare API Token（输入内容不显示）：'
IFS= read -r -s CF_API_TOKEN
printf '\n'
if [ -z "$CF_API_TOKEN" ]; then
  echo "未输入 token，已停止。" >&2
  exit 1
fi
trap 'unset CF_API_TOKEN' EXIT INT TERM

cf() {
  local method="$1" path="$2" body="${3:-}"
  if [ -n "$body" ]; then
    curl -sS -X "$method" -H "Authorization: Bearer $CF_API_TOKEN" \
      -H "Content-Type: application/json" --data "$body" "$API$path"
  else
    curl -sS -X "$method" -H "Authorization: Bearer $CF_API_TOKEN" "$API$path"
  fi
}

export CF_API_TOKEN

echo "→ 查询 zone…"
ZONE_JSON=$(cf GET "/zones?name=$ZONE_NAME")
ZONE_ID=$(printf '%s' "$ZONE_JSON" | python3 -c 'import json,sys
try:
    d = json.load(sys.stdin)
except Exception:
    print(""); raise SystemExit
if not d.get("success"):
    print(json.dumps(d.get("errors"), ensure_ascii=False), file=sys.stderr); raise SystemExit
r = d.get("result") or []
print(r[0]["id"] if r else "")')
if [ -z "$ZONE_ID" ]; then
  echo "未找到 zone $ZONE_NAME——token 无效或缺少 Zone→Zone→Read 权限（上方 errors 为 API 原始报错）。" >&2
  echo "控制台核对：My Profile → API Tokens → 该 token → Permissions 应含 Zone/Zone/Read，Zone Resources 应含 healgardens.com。" >&2
  exit 1
fi
echo "  zone_id = $ZONE_ID"

echo "→ 1/3 Browser Cache TTL → Respect Existing Headers…"
cf PATCH "/zones/$ZONE_ID/settings/browser_cache_ttl" '{"value":0}' \
  | python3 -c 'import json,sys; print("  ok" if json.load(sys.stdin)["success"] else "  失败")'

echo "→ 2/3 缓存规则（$RULE_DESCRIPTION + $CANVAS_RULE_DESCRIPTION + $ASSET_RULE_DESCRIPTION + $SITEMAP_RULE_DESCRIPTION）…"
ZONE_ID="$ZONE_ID" RULE_DESCRIPTION="$RULE_DESCRIPTION" CANVAS_RULE_DESCRIPTION="$CANVAS_RULE_DESCRIPTION" ASSET_RULE_DESCRIPTION="$ASSET_RULE_DESCRIPTION" SITEMAP_RULE_DESCRIPTION="$SITEMAP_RULE_DESCRIPTION" python3 <<'PYEOF' > /tmp/cf-rule-payload.json
import json, os
def cache_rule(description, expression, edge_ttl):
    return {
        "description": description,
        "expression": expression,
        "action": "set_cache_settings",
        "action_parameters": {
            "cache": True,
            "edge_ttl": {"mode": "override_origin", "default": edge_ttl},
            "browser_ttl": {"mode": "respect_origin"},
        },
        "enabled": True,
    }

def asset_cache_rule(description, expression, edge_ttl, browser_ttl):
    rule = cache_rule(description, expression, edge_ttl)
    rule["action_parameters"]["browser_ttl"] = {
        "mode": "override_origin",
        "default": browser_ttl,
    }
    return rule

print(json.dumps({"rules": [
    cache_rule(
        os.environ["RULE_DESCRIPTION"],
        ('starts_with(http.request.uri.path, "/town/city/") '
         'or starts_with(http.request.uri.path, "/town/knowledge/")'),
        2592000,
    ),
    cache_rule(
        os.environ["CANVAS_RULE_DESCRIPTION"],
        'starts_with(http.request.uri.path, "/town/canvas-town/")',
        86400,
    ),
    asset_cache_rule(
        os.environ["ASSET_RULE_DESCRIPTION"],
        '(starts_with(http.request.uri.path, "/town/assets/") '
        'or starts_with(http.request.uri.path, "/clinic/assets/"))',
        86400,
        14400,
    ),
    cache_rule(
        os.environ["SITEMAP_RULE_DESCRIPTION"],
        'http.request.uri.path in {"/sitemap.xml" "/town/sitemap.xml" "/robots.txt"}',
        3600,
    ),
]}))
PYEOF
cf PUT "/zones/$ZONE_ID/rulesets/phases/http_request_cache_settings/entrypoint" "$(cat /tmp/cf-rule-payload.json)" \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  ok" if d.get("success") else "  失败: "+json.dumps(d.get("errors"), ensure_ascii=False))'
rm -f /tmp/cf-rule-payload.json

if [ "${CF_APPLY_WAF_RULES:-0}" = "1" ]; then
  echo "→ 3/4 WAF scanner probe rule…"
  WAF_RULE_PAYLOAD=$(python3 - <<'PYEOF'
import json

expression = (
    '(http.request.uri.path matches "(?i)^/(wp-admin|wp-content|wp-includes)(/|$)") '
    'or (http.request.uri.path matches "(?i)\\.php$" '
    'and not starts_with(http.request.uri.path, "/api/")) '
    'or (http.request.uri.path matches "(?i)^/\\.git(/|$)") '
    'or http.request.uri.path in {"/.env" "/.env.local"}'
)
print(json.dumps({
    "description": "herbal-town block common scanner probes",
    "expression": expression,
    "action": "block",
}))
PYEOF
  )
  WAF_RULESET_JSON=$(cf GET "/zones/$ZONE_ID/rulesets/phases/http_request_firewall_custom/entrypoint")
  WAF_RULESET_ID=$(printf '%s' "$WAF_RULESET_JSON" | python3 -c 'import json,sys; d=json.load(sys.stdin); print((d.get("result") or {}).get("id", ""))')
  WAF_RULE_EXISTS=$(printf '%s' "$WAF_RULESET_JSON" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("1" if any(r.get("description") == "herbal-town block common scanner probes" for r in (d.get("result") or {}).get("rules", [])) else "0")')
  if [ "$WAF_RULE_EXISTS" = "1" ]; then
    echo "  已存在，跳过重复创建"
  elif [ -n "$WAF_RULESET_ID" ]; then
    cf POST "/zones/$ZONE_ID/rulesets/$WAF_RULESET_ID/rules" "$WAF_RULE_PAYLOAD" \
      | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  ok" if d.get("success") else "  失败: "+json.dumps(d.get("errors"), ensure_ascii=False))'
  else
    WAF_RULESET_PAYLOAD=$(python3 - "$WAF_RULE_PAYLOAD" <<'PYEOF'
import json, sys
rule = json.loads(sys.argv[1])
print(json.dumps({
    "name": "herbal-town scanner probes",
    "kind": "zone",
    "description": "Block common WordPress, PHP shell, and dotfile probes",
    "phase": "http_request_firewall_custom",
    "rules": [rule],
}))
PYEOF
    )
    cf POST "/zones/$ZONE_ID/rulesets" "$WAF_RULESET_PAYLOAD" \
      | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  ok" if d.get("success") else "  失败: "+json.dumps(d.get("errors"), ensure_ascii=False))'
  fi
else
  echo "→ 3/4 WAF scanner probe rule… skipped (set CF_APPLY_WAF_RULES=1 to apply)"
fi

if [ "${CF_ENABLE_BOT_FIGHT_MODE:-0}" = "1" ]; then
  echo "→ 4/4 Bot Fight Mode…"
  cf PUT "/zones/$ZONE_ID/bot_management" '{"fight_mode":true}' \
    | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  ok" if d.get("success") else "  失败: "+json.dumps(d.get("errors"), ensure_ascii=False))'
else
  echo "→ 4/4 Bot Fight Mode… skipped (set CF_ENABLE_BOT_FIGHT_MODE=1 to apply)"
fi

echo "完成。验收：curl -sI https://healgardens.com/town/city/nanning/ 应出现 cf-cache-status: HIT"
