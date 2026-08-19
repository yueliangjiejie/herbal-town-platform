#!/usr/bin/env bash
# 一次性修复 DMARC 记录错误并配置 Email Routing 两个转发地址：
#   dmarc@healgardens.com    → 目标 Gmail（供 DMARC 报告投递，消除 CF 安全见解报错）
#   security@healgardens.com → 目标 Gmail（接通 /.well-known/security.txt 的联系渠道）
#
# 用法（在你自己的交互式终端运行）：
#   ./deployment/fix-dmarc-email-routing.sh
# 运行时两次输入：API Token（隐藏）、目标 Gmail 地址（明文）。
# Token 权限要求（建议用完即删）：
#   Zone → Zone → Read；Zone → DNS → Edit；
#   Zone → Email Routing Rules → Edit；Account → Email Routing Addresses → Edit
# Zone Resources 限定 healgardens.com。

set -euo pipefail
ZONE_NAME="healgardens.com"
API="https://api.cloudflare.com/client/v4"

if [[ ! -t 0 ]] || [[ ! -t 1 ]]; then
  echo "错误：必须在当前可见的交互式终端中运行本脚本。" >&2
  exit 1
fi

echo "请粘贴 Cloudflare API Token（输入内容不显示）："
IFS= read -r -s CF_TOKEN
echo
echo -n "请输入目标 Gmail 地址（转发终点）："
IFS= read -r DEST_EMAIL
[[ "$DEST_EMAIL" == *@* ]] || { echo "邮箱格式不对，已停止。" >&2; exit 1; }

cf() {
  local method=$1 path=$2 data=${3:-}
  if [[ -n "$data" ]]; then
    curl -sS --max-time 30 -X "$method" "$API$path" \
      -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json" --data "$data"
  else
    curl -sS --max-time 30 -X "$method" "$API$path" \
      -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json"
  fi
}

jget() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)" 2>/dev/null || true; }

echo "→ 解析区域……"
ZONE_ID=$(cf GET "/zones?name=$ZONE_NAME" | jget 'd["result"][0]["id"] if d.get("success") and d.get("result") else ""')
[[ -n "$ZONE_ID" ]] || { echo "无法解析区域：检查 Token 的 Zone:Read 权限。原始返回：" >&2; cf GET "/zones?name=$ZONE_NAME" >&2; exit 1; }
echo "  区域 ID：$ZONE_ID"

echo "→ 检查 Email Routing 状态……"
ROUTING_STATUS=$(cf GET "/zones/$ZONE_ID/email/routing" | jget 'd["result"]["status"] if d.get("success") else ""')
echo "  当前状态：${ROUTING_STATUS:-未知}"
if [[ "$ROUTING_STATUS" != "enabled" ]]; then
  echo "→ 启用 Email Routing（会自动补 MX/SPF 记录，已有记录不会冲突）……"
  cf POST "/zones/$ZONE_ID/email/routing/enable" '{"enabled":true}' | jget '"success" if d.get("success") else "failed: "+json.dumps(d.get("errors"))' | sed 's/^/  /'
fi

echo "→ 确保目标地址已登记：$DEST_EMAIL"
DEST_ID=""
for attempt in 1 2 3; do
  DEST_JSON=$(cf GET "/zones/$ZONE_ID/email/routing/addresses")
  DEST_ID=$(echo "$DEST_JSON" | jget 'next((a["id"] for a in d.get("result",[]) if a.get("email")==sys.argv[1]), "")' "$DEST_EMAIL")
  DEST_VERIFIED=$(echo "$DEST_JSON" | jget 'next((str(a.get("verified")) for a in d.get("result",[]) if a.get("email")==sys.argv[1]), "")' "$DEST_EMAIL")
  if [[ -z "$DEST_ID" ]]; then
    echo "  目标地址不存在，创建并触发验证邮件……"
    cf POST "/zones/$ZONE_ID/email/routing/addresses" "{\"email\":\"$DEST_EMAIL\"}" | jget '"created" if d.get("success") else "failed: "+json.dumps(d.get("errors"))' | sed 's/^/  /'
    sleep 2
  elif [[ "$DEST_VERIFIED" == "True" ]]; then
    echo "  目标地址已验证 ✓"
    break
  else
    echo "  目标地址待验证：请到 $DEST_EMAIL 收 Cloudflare 验证邮件并点击链接。"
    echo "  点击后回到此终端按回车继续（第 $attempt/3 次）……"
    IFS= read -r _
  fi
done
[[ -n "$DEST_ID" ]] || { echo "目标地址未就绪，无法继续。可稍后重跑本脚本。" >&2; exit 1; }
DEST_VERIFIED=$(cf GET "/zones/$ZONE_ID/email/routing/addresses" | jget 'next((str(a.get("verified")) for a in d.get("result",[]) if a.get("email")==sys.argv[1]), "")' "$DEST_EMAIL")
[[ "$DEST_VERIFIED" == "True" ]] || { echo "目标地址仍未验证（可能验证邮件还没点）。转发规则仍会先建好，验证完成后即生效。" >&2; }

create_rule() {
  local local_part=$1
  local address="${local_part}@${ZONE_NAME}"
  local existing
  existing=$(cf GET "/zones/$ZONE_ID/email/routing/rules" | jget 'next(("exists" for r in d.get("result",[]) if any(m.get("value")==sys.argv[1] for m in r.get("matchers",[]))), "")' "$address")
  if [[ -n "$existing" ]]; then
    echo "  转发规则已存在：$address ✓"
    return
  fi
  cf POST "/zones/$ZONE_ID/email/routing/rules" "$(python3 -c "import json,sys; print(json.dumps({'name':'forward '+sys.argv[1],'enabled':True,'matchers':[{'type':'literal','field':'to','value':sys.argv[1]}],'actions':[{'type':'forward','value':[sys.argv[2]]}]}))" "$address" "$DEST_ID")" | jget '"created" if d.get("success") else "failed: "+json.dumps(d.get("errors"))' | sed 's/^/  /'
}

echo "→ 创建转发规则……"
create_rule dmarc
create_rule security

echo "→ 更新 _dmarc TXT 记录……"
DMARC_CONTENT='v=DMARC1; p=none; sp=none; rua=mailto:dmarc@healgardens.com; fo=1'
REC_ID=$(cf GET "/zones/$ZONE_ID/dns_records?type=TXT&name=_dmarc.$ZONE_NAME" | jget 'd["result"][0]["id"] if d.get("success") and d.get("result") else ""')
if [[ -n "$REC_ID" ]]; then
  cf PATCH "/zones/$ZONE_ID/dns_records/$REC_ID" "{\"content\":\"$DMARC_CONTENT\"}" | jget '"updated" if d.get("success") else "failed: "+json.dumps(d.get("errors"))' | sed 's/^/  /'
else
  cf POST "/zones/$ZONE_ID/dns_records" "{\"type\":\"TXT\",\"name\":\"_dmarc.$ZONE_NAME\",\"content\":\"$DMARC_CONTENT\"}" | jget '"created" if d.get("success") else "failed: "+json.dumps(d.get("errors"))' | sed 's/^/  /'
fi

echo
echo "完成。生效后可用以下命令验证（约几分钟）："
echo "  curl -s 'https://cloudflare-dns.com/dns-query?name=_dmarc.$ZONE_NAME&type=TXT' -H 'accept: application/dns-json'"
echo "Token 用完请在 Cloudflare → My Profile → API Tokens 里删除。"
