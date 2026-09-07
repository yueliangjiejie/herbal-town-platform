#!/usr/bin/env bash
set -euo pipefail

base_url="${1:-${DEPLOY_PUBLIC_URL:-}}"
if [[ -z "$base_url" ]]; then
  echo "NPC readiness 缺少生产站点地址" >&2
  exit 2
fi
base_url="${base_url%/}"

response_file="$(mktemp)"
trap 'rm -f "$response_file"' EXIT

for attempt in 1 2; do
  http_code="$(curl --silent --show-error --max-time 45 \
    --output "$response_file" --write-out '%{http_code}' \
    "$base_url/api/town/npc-chat" \
    -H 'Content-Type: application/json' \
    --data '{"npc_id":"li-shizhen","message":"你好，请用一句话介绍小镇玩法","history":[]}')"

  if [[ "$http_code" == "200" ]] && python3 - "$response_file" <<'PY'
import json
import sys

try:
    payload = json.load(open(sys.argv[1], encoding="utf-8"))
    data = payload.get("data", {})
except (OSError, ValueError, TypeError):
    print("NPC readiness: invalid_json")
    raise SystemExit(1)

ready = data.get("model_generated") is True and data.get("degraded") is False
print(
    "NPC readiness:",
    "ready" if ready else "unavailable",
    f"model_generated={data.get('model_generated')}",
    f"degraded={data.get('degraded')}",
    f"risk={bool(data.get('risk'))}",
)
raise SystemExit(0 if ready else 1)
PY
  then
    exit 0
  fi

  if [[ "$attempt" == "1" ]]; then
    echo "NPC readiness 首次未通过，5 秒后重试" >&2
    sleep 5
  fi
done

echo "NPC 能力验收未通过：网站已部署，但不得标记为完整生产可用" >&2
exit 1
