#!/usr/bin/env bash
set +x
set -euo pipefail

base_url="${1:-${DEPLOY_PUBLIC_URL:-}}"
[[ -n "$base_url" ]] || { echo "NPC readiness 缺少生产站点地址" >&2; exit 2; }
base_url="${base_url%/}"
[[ -n "${JWT_SECRET:-}" ]] || { echo "NPC readiness 缺少部署诊断签名配置" >&2; exit 1; }
response_file="$(mktemp)"
trap 'rm -f "$response_file"' EXIT

for attempt in 1 2; do
  # Match the backend's bounded model timeout; curl failures must reach retry handling.
  if http_code="$(python3 - <<'TOKEN' | curl --config - --silent --show-error --max-time 195 \
    --output "$response_file" --write-out '%{http_code}' \
    "$base_url/api/town/npc-readiness" -H 'Content-Type: application/json' \
    --data '{}'
import base64, hashlib, hmac, json, os, time
encode = lambda value: base64.urlsafe_b64encode(value).decode().rstrip("=")
header = encode(b'{"alg":"HS256","typ":"JWT"}')
payload = encode(json.dumps({"purpose":"npc-readiness","exp":int(time.time())+240}).encode())
message = header + "." + payload
signature = encode(hmac.new(os.environ["JWT_SECRET"].encode(), message.encode(), hashlib.sha256).digest())
print('header = "Authorization: Bearer ' + message + '.' + signature + '"')
TOKEN
)"; then
    result=0
    python3 - "$response_file" "$http_code" <<'PY' || result=$?
import json
import sys

status = int(sys.argv[2])
if status == 429 or status >= 500:
    print("NPC readiness: transient_http_error")
    raise SystemExit(11)
if status != 200:
    print("NPC readiness: rejected")
    raise SystemExit(10)
try:
    data = json.load(open(sys.argv[1], encoding="utf-8"))["data"]
    ready = data.get("model_generated") is True and data.get("degraded") is False and not data.get("risk")
except (OSError, ValueError, TypeError, KeyError, AttributeError):
    print("NPC readiness: invalid_response")
    raise SystemExit(10)
print("NPC readiness:", "ready" if ready else "unavailable")
if ready:
    raise SystemExit(0)
# Unknown errors fail closed. Never print provider response bodies or error text.
raise SystemExit(11 if data.get("reason") in {"timeout", "network", "rate_limit", "provider"} else 10)
PY
    [[ "$result" == 0 ]] && exit 0
    [[ "$result" == 10 ]] && break
  fi
  if [[ "$attempt" == 1 ]]; then
    echo "NPC readiness 临时故障，5 秒后重试一次" >&2
    sleep 5
  fi
done

echo "NPC 能力验收未通过：网站已部署，不回滚正常功能" >&2
exit 1
