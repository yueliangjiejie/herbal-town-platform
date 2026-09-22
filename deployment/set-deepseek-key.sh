#!/usr/bin/env bash

set -euo pipefail

ssh_target="${DEPLOY_SSH_TARGET:-root@43.135.177.122}"
verify_only="${VERIFY_ONLY:-0}"
model_provider="${MODEL_PROVIDER:-deepseek}"
local_convex_url="http://127.0.0.1:13210"
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
convex_app_dir="$project_root/ai-town"
convex_cli="$convex_app_dir/node_modules/.bin/convex"
ssh_control_socket="/private/tmp/herbal-town-ssh-$$.sock"
ssh_master_started=false
previous_provider=""

case "$model_provider" in
  deepseek)
    provider_label="DeepSeek"
    secret_name="DEEPSEEK_API_KEY"
    chat_model_name="DEEPSEEK_CHAT_MODEL"
    chat_model_value="deepseek-v4-flash"
    api_url_name="DEEPSEEK_API_URL"
    api_url_value="https://api.deepseek.com"
    ;;
  zhipu)
    provider_label="智谱"
    secret_name="ZHIPU_API_KEY"
    chat_model_name="ZHIPU_CHAT_MODEL"
    chat_model_value="glm-4.7-flash"
    api_url_name="ZHIPU_API_URL"
    # Coding Plan 订阅额度仅走编程专用端点；标准按量端点会对 5.3 系列报 1113
    api_url_value="https://open.bigmodel.cn/api/coding/paas/v4"
    ;;
  *)
    echo "不支持的模型提供商：$model_provider" >&2
    exit 1
    ;;
esac
ssh_auth_options=(-o IdentitiesOnly=yes -o IdentityAgent=none)
if [[ -n "${DEPLOY_SSH_IDENTITY:-}" ]]; then
  if [[ ! -f "$DEPLOY_SSH_IDENTITY" ]]; then
    echo "指定的 SSH 私钥文件不存在，已停止。" >&2
    exit 1
  fi
  ssh_auth_options+=(
    -o PasswordAuthentication=no
    -o PreferredAuthentications=publickey
    -i "$DEPLOY_SSH_IDENTITY"
  )
else
  ssh_auth_options+=(
    -o PubkeyAuthentication=no
    -o PreferredAuthentications=password,keyboard-interactive
    -o NumberOfPasswordPrompts=1
  )
fi

cleanup() {
  unset model_key admin_key 2>/dev/null || true
  if [[ "$ssh_master_started" == true ]]; then
    ssh "${ssh_auth_options[@]}" \
      -S "$ssh_control_socket" -O exit "$ssh_target" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

if [[ ! -t 0 || ! -t 1 ]]; then
  echo "错误：必须在当前可见的交互式终端中运行本脚本。" >&2
  exit 1
fi

echo "目标服务器：$ssh_target"
if [[ "$verify_only" == "1" ]]; then
  echo "验证模式：只调用 $provider_label 内部模型测试，不读取、显示或修改已保存的密钥。"
else
  echo "本脚本只将 $provider_label 密钥写入 Convex 服务端环境，不写入仓库或本地 .env。"
fi

if [[ ! -x "$convex_cli" ]]; then
  echo "未找到项目内的 Convex CLI，请先安装 ai-town 依赖。" >&2
  exit 1
fi

echo "请在当前可见终端完成一次 SSH 认证。认证成功后后续命令会复用该连接。"
ssh -M -S "$ssh_control_socket" \
  "${ssh_auth_options[@]}" \
  -o ControlPersist=no \
  -o ExitOnForwardFailure=yes \
  -fnNT \
  -L 127.0.0.1:13210:127.0.0.1:3210 \
  "$ssh_target"
ssh_master_started=true

for _ in {1..20}; do
  if curl --noproxy "*" --fail --silent --max-time 1 "$local_convex_url/version" >/dev/null; then
    break
  fi
  sleep 0.5
done

if ! curl --noproxy "*" --fail --silent --max-time 2 "$local_convex_url/version" >/dev/null; then
  echo "无法连接服务器 Convex，已停止；未写入密钥。" >&2
  exit 1
fi

if ssh "${ssh_auth_options[@]}" -S "$ssh_control_socket" "$ssh_target" \
  "docker ps >/dev/null 2>&1"; then
  remote_docker="docker"
elif ssh "${ssh_auth_options[@]}" -S "$ssh_control_socket" "$ssh_target" \
  "sudo -n docker ps >/dev/null 2>&1"; then
  remote_docker="sudo -n docker"
else
  echo "云服务器账号已登录，但无权访问 Docker。已停止；未写入密钥。" >&2
  echo "请先在腾讯云终端授予该账号 Docker 访问权限，然后重新登录。" >&2
  exit 1
fi

convex_container="$({
  ssh "${ssh_auth_options[@]}" -S "$ssh_control_socket" "$ssh_target" \
    "$remote_docker ps --filter publish=3210 --format '{{.ID}}' | head -n 1"
} 2>/dev/null)"
if [[ -z "$convex_container" ]]; then
  echo "未找到运行中的 Convex 容器，已停止；未写入密钥。" >&2
  exit 1
fi

admin_key="$({
  ssh "${ssh_auth_options[@]}" -S "$ssh_control_socket" "$ssh_target" \
    "$remote_docker exec '$convex_container' ./generate_admin_key.sh"
} 2>/dev/null | tail -n 1)"
if [[ -z "$admin_key" ]]; then
  echo "无法获取 Convex 临时管理凭据，已停止；未写入密钥。" >&2
  exit 1
fi

active_provider="$(
  cd "$convex_app_dir"
  CONVEX_SELF_HOSTED_URL="$local_convex_url" \
  CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key" \
    "$convex_cli" env get LLM_PROVIDER 2>/dev/null || true
)"
if [[ "$verify_only" == "1" && "$active_provider" != "$model_provider" ]]; then
  echo "当前激活的模型提供商是 ${active_provider:-未设置}，不是 $model_provider；已停止，避免误报。" >&2
  exit 1
fi

if [[ "$verify_only" != "1" ]]; then
  printf '如旧密钥曾暴露，请先在对应控制台作废；确认可安全录入后输入 ROTATED：'
  IFS= read -r rotation_confirmation
  rotation_confirmation="${rotation_confirmation#"${rotation_confirmation%%[![:space:]]*}"}"
  rotation_confirmation="${rotation_confirmation%"${rotation_confirmation##*[![:space:]]}"}"
  if [[ "$rotation_confirmation" != "ROTATED" ]]; then
    echo "未确认旧密钥已作废，已停止。" >&2
    exit 1
  fi

  printf '请输入新 %s API Key（输入内容不显示）：' "$provider_label"
  IFS= read -r -s model_key
  printf '\n'

  if [[ "$model_key" =~ [[:space:]] || ${#model_key} -lt 20 ]]; then
    unset model_key
    echo "密钥格式校验未通过，已停止；未向服务器写入任何内容。" >&2
    exit 1
  fi

  echo "正在写入 Convex 服务端环境……"
  printf '%s' "$model_key" | \
    (
      cd "$convex_app_dir"
      CONVEX_SELF_HOSTED_URL="$local_convex_url" \
      CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key" \
        "$convex_cli" env set "$secret_name" >/dev/null
    )

  unset model_key

  if ! (
    cd "$convex_app_dir"
    CONVEX_SELF_HOSTED_URL="$local_convex_url" \
    CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key" \
      "$convex_cli" env list
  ) | \
    awk -F= -v name="$secret_name" '$1 == name { found=1 } END { exit found ? 0 : 1 }'; then
    echo "写入后校验失败，请不要继续验收 NPC。" >&2
    exit 1
  fi

  previous_provider="$active_provider"
  (
    cd "$convex_app_dir"
    export CONVEX_SELF_HOSTED_URL="$local_convex_url"
    export CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key"
    "$convex_cli" env set "$chat_model_name" "$chat_model_value" >/dev/null
    "$convex_cli" env set "$api_url_name" "$api_url_value" >/dev/null
    "$convex_cli" env set LLM_PROVIDER "$model_provider" >/dev/null
  )
fi

echo "正在执行 $provider_label 内部连通测试……"
if ! (
  cd "$convex_app_dir"
  CONVEX_SELF_HOSTED_URL="$local_convex_url" \
  CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key" \
    "$convex_cli" run testing:testCompletion >/dev/null
); then
  if [[ "$verify_only" != "1" && -n "$previous_provider" ]]; then
    (
      cd "$convex_app_dir"
      CONVEX_SELF_HOSTED_URL="$local_convex_url" \
      CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key" \
        "$convex_cli" env set LLM_PROVIDER "$previous_provider" >/dev/null
    )
    echo "模型测试失败，已恢复原模型提供商。" >&2
  fi
  exit 1
fi

unset admin_key
if [[ "$verify_only" == "1" ]]; then
  echo "完成：$provider_label 内部连通测试通过，未读取或输出密钥值。"
else
  echo "完成：$provider_label API Key 已写入 Convex 服务端，且内部连通测试通过。"
fi
