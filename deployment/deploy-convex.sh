#!/usr/bin/env bash
set -euo pipefail

# 通过现有生产 SSH 通道部署自托管 Convex，并初始化默认世界。
# 管理凭证只在本进程内短暂存在，不写入仓库、文件或 CI 输出。

DEPLOY_SSH_TARGET="${DEPLOY_SSH_TARGET:?missing DEPLOY_SSH_TARGET}"
RELEASE_VERSION="${RELEASE_VERSION:-manual}"
CONVEX_LOCAL_URL="${CONVEX_LOCAL_URL:-http://127.0.0.1:13210}"
CONVEX_APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../ai-town" && pwd)"
SSH_CONTROL_SOCKET="${RUNNER_TEMP:-/private/tmp}/herbal-town-convex-ssh-$$.sock"
SSH_CONTROL_STARTED=false

cleanup() {
  set +e
  unset admin_key CONVEX_SELF_HOSTED_URL CONVEX_SELF_HOSTED_ADMIN_KEY
  if [[ "$SSH_CONTROL_STARTED" == true ]]; then
    ssh -S "$SSH_CONTROL_SOCKET" -O exit "$DEPLOY_SSH_TARGET" >/dev/null 2>&1 || true
  fi
  rm -f "$SSH_CONTROL_SOCKET"
}
trap cleanup EXIT INT TERM

ssh -M -S "$SSH_CONTROL_SOCKET" \
  -o IdentitiesOnly=yes \
  -o IdentityAgent=none \
  -o ControlPersist=no \
  -o ExitOnForwardFailure=yes \
  -fnNT \
  -L 127.0.0.1:13210:127.0.0.1:3210 \
  "$DEPLOY_SSH_TARGET"
SSH_CONTROL_STARTED=true

remote_docker="$(ssh -S "$SSH_CONTROL_SOCKET" "$DEPLOY_SSH_TARGET" \
  'if docker ps >/dev/null 2>&1; then printf docker; elif sudo -n docker ps >/dev/null 2>&1; then printf "sudo -n docker"; else exit 1; fi')"
convex_container="$(ssh -S "$SSH_CONTROL_SOCKET" "$DEPLOY_SSH_TARGET" \
  "$remote_docker ps --filter publish=3210 --format '{{.ID}}' | head -n 1")"
if [[ -z "$convex_container" ]]; then
  echo "未找到运行中的生产 Convex 容器。" >&2
  exit 1
fi

admin_key="$(ssh -S "$SSH_CONTROL_SOCKET" "$DEPLOY_SSH_TARGET" \
  "$remote_docker exec '$convex_container' ./generate_admin_key.sh" | tail -n 1)"
if [[ -z "$admin_key" ]]; then
  echo "无法生成生产 Convex 管理凭证。" >&2
  exit 1
fi

export CONVEX_SELF_HOSTED_URL="$CONVEX_LOCAL_URL"
export CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key"
cd "$CONVEX_APP_DIR"

echo "→ 部署 Convex 函数（$RELEASE_VERSION）"
npx convex deploy --typecheck enable --message "$RELEASE_VERSION"

echo "→ 初始化生产默认世界"
npx convex run init '{}'
status="$(npx convex run world:defaultWorldStatus)"
printf '%s\n' "$status" | grep -q 'worldId'
printf '%s\n' "$status" | grep -q 'engineId'
echo "Convex default world is ready"

# 同步模型供应商配置（密钥只经 GitHub production 环境的 secret 传入，不落仓库/日志）。
# 与旧版不同：三家的密钥全部同步（而非只同步优先级最高的一家），
# 这样线上"一键换模型"按钮才能在 DeepSeek / 智谱 / OpenCode Zen 之间自由切换。
# 未配置任何密钥时保留既有 Convex 环境不变，仅给出醒目提示。
echo "→ 同步模型供应商环境"
base_provider=""
synced_labels=()
if [[ -n "${DEEPSEEK_API_KEY:-}" ]]; then
  printf '%s' "$DEEPSEEK_API_KEY" | npx convex env set DEEPSEEK_API_KEY >/dev/null
  npx convex env set DEEPSEEK_API_URL "https://api.deepseek.com" >/dev/null
  npx convex env set DEEPSEEK_CHAT_MODEL "${DEEPSEEK_CHAT_MODEL:-deepseek-v4-flash}" >/dev/null
  base_provider="deepseek"
  synced_labels+=("DeepSeek（${DEEPSEEK_CHAT_MODEL:-deepseek-v4-flash}）")
fi
if [[ -n "${ZHIPU_API_KEY:-}" ]]; then
  printf '%s' "$ZHIPU_API_KEY" | npx convex env set ZHIPU_API_KEY >/dev/null
  npx convex env set ZHIPU_API_URL "https://open.bigmodel.cn/api/paas/v4" >/dev/null
  npx convex env set ZHIPU_CHAT_MODEL "${ZHIPU_CHAT_MODEL:-glm-4.7-flash}" >/dev/null
  base_provider="${base_provider:-zhipu}"
  synced_labels+=("智谱（${ZHIPU_CHAT_MODEL:-glm-4.7-flash}）")
fi
if [[ -n "${TOKENDANCE_API_KEY:-}" ]]; then
  printf '%s' "$TOKENDANCE_API_KEY" | npx convex env set TOKENDANCE_API_KEY >/dev/null
  npx convex env set TOKENDANCE_API_URL "${TOKENDANCE_API_URL:-https://tokendance.space/gateway}" >/dev/null
  npx convex env set TOKENDANCE_CHAT_MODEL "${TOKENDANCE_CHAT_MODEL:-glm-4.5-air}" >/dev/null
  base_provider="${base_provider:-tokendance}"
  synced_labels+=("TokenDance 网关（${TOKENDANCE_CHAT_MODEL:-glm-4.5-air}）")
fi
if [[ -n "${OPENCODE_ZEN_API_KEY:-}" ]]; then
  printf '%s' "$OPENCODE_ZEN_API_KEY" | npx convex env set LLM_API_KEY >/dev/null
  npx convex env set LLM_API_URL "https://opencode.ai/zen" >/dev/null
  npx convex env set LLM_MODEL "${OPENCODE_ZEN_MODEL:-deepseek-v4-flash-free}" >/dev/null
  npx convex env set LLM_EMBEDDING_MODEL "local-hash-1024" >/dev/null
  base_provider="${base_provider:-custom}"
  synced_labels+=("OpenCode Zen 免费档（${OPENCODE_ZEN_MODEL:-deepseek-v4-flash-free}）")
fi
if [[ -n "$base_provider" ]]; then
  npx convex env set LLM_PROVIDER "$base_provider" >/dev/null
  echo "默认供应商：$base_provider；已同步：${synced_labels[*]}"
  echo "线上可在地图左上角「模型」按钮中一键切换已配密钥的供应商。"
else
  echo "⚠️ GitHub production 环境未配置 DEEPSEEK_API_KEY / ZHIPU_API_KEY / TOKENDANCE_API_KEY / OPENCODE_ZEN_API_KEY，NPC 对话将继续退化为降级话术" >&2
fi

# 同步经方医馆 JWT 验证密钥（与 FastAPI 后端 jwt_secret 同值），
# 供 Convex 本地验签「一键换模型」的管理员凭证（admin/operator）。
if [[ -n "${JWT_SECRET:-}" ]]; then
  printf '%s' "$JWT_SECRET" | npx convex env set JWT_SECRET >/dev/null
  echo "已同步管理员 JWT 验证密钥（换模型按钮鉴权用）"
else
  echo "⚠️ 未配置 JWT_SECRET，线上换模型按钮将无法通过管理员校验" >&2
fi

echo "→ 生产 LLM 链路自检"
if npx convex run agent/diagnostics:llmPing '{}'; then
  echo "LLM ping 完成（ok=false 时请查看上方 error 字段：多为密钥缺失/失效/欠费）"
else
  echo "⚠️ LLM 自检调用失败，NPC 对话将退化为降级话术，请优先排查模型配置" >&2
fi
