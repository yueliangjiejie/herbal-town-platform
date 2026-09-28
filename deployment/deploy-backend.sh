#!/usr/bin/env bash
# 部署 FastAPI 后端（clinic/backend/app 代码）到生产服务器并重启 systemd 服务。
# 同步应用代码；只在缺失时为凭证库生成服务端主密钥，不读取或覆盖其他 .env 配置。
# 用法：DEPLOY_SSH_TARGET=ubuntu@1.2.3.4 DEPLOY_ROOT=/srv/herbal-town-platform ./deployment/deploy-backend.sh
set -euo pipefail

TARGET="${DEPLOY_SSH_TARGET:?missing DEPLOY_SSH_TARGET (user@host)}"
DEPLOY_ROOT="${DEPLOY_ROOT:?missing DEPLOY_ROOT (absolute path on server)}"
GOOGLE_ADMIN_EMAIL="${GOOGLE_ADMIN_EMAIL:?missing GOOGLE_ADMIN_EMAIL (verified Google account)}"
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_SRC="$REPO_ROOT/clinic/backend/app"
# 运行期读知识库的依赖清单：部署脚本按它逐条下沉，测试按它校验完整性。
RUNTIME_ASSETS="$REPO_ROOT/deployment/knowledge-runtime-assets.txt"

case "$DEPLOY_ROOT" in
  /*) ;;
  *) echo "DEPLOY_ROOT must be absolute" >&2; exit 1 ;;
esac
if [[ ! "$GOOGLE_ADMIN_EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]]; then
  echo "GOOGLE_ADMIN_EMAIL must be one email address" >&2
  exit 1
fi

echo "== rsync app code to $TARGET:$DEPLOY_ROOT/clinic/backend/app =="
# 目标目录归 herbal-town 服务用户所有，远端 rsync 需经 sudo 提权写入，
# 并统一落地为 herbal-town:herbal-town，避免服务读不到文件。
rsync -az --delete \
  --rsync-path="sudo -n rsync" \
  --chown=herbal-town:herbal-town \
  --exclude '__pycache__' \
  --exclude '*.pyc' \
  "$BACKEND_SRC/" "$TARGET:$DEPLOY_ROOT/clinic/backend/app/"

if [[ ! -f "$RUNTIME_ASSETS" ]]; then
  echo "missing runtime asset manifest: $RUNTIME_ASSETS" >&2
  exit 1
fi
echo "== publish knowledge runtime assets =="
# 逐条同步清单中的知识库文件。app/ 只 rsync 一次（--delete），
# 这里额外下沉的是「部署根下、app/ 之外」的运行期依赖（如 sources.json）。
runtime_assets=()
while IFS= read -r runtime_asset || [[ -n "$runtime_asset" ]]; do
  runtime_assets+=("$runtime_asset")
done < "$RUNTIME_ASSETS"
for runtime_asset in "${runtime_assets[@]}"; do
  runtime_asset="${runtime_asset%%$'\r'}"
  [[ -z "$runtime_asset" || "$runtime_asset" == \#* ]] && continue
  asset_source="$REPO_ROOT/$runtime_asset"
  if [[ ! -f "$asset_source" ]]; then
    echo "missing runtime asset: $runtime_asset" >&2
    exit 1
  fi
  asset_dir="$DEPLOY_ROOT/$(dirname "$runtime_asset")"
  # -n prevents ssh from consuming the remaining manifest lines on stdin.
  ssh -n "$TARGET" "sudo -n install -d -o herbal-town -g herbal-town '$asset_dir'"
  rsync -az \
    --rsync-path="sudo -n rsync" \
    --chown=herbal-town:herbal-town \
    "$asset_source" "$TARGET:$DEPLOY_ROOT/$runtime_asset"
  ssh -n "$TARGET" "sudo -n test -s '$DEPLOY_ROOT/$runtime_asset'"
done

ssh "$TARGET" "sudo -n chown -R herbal-town:herbal-town '$DEPLOY_ROOT/clinic/backend/app'"

echo "== ensure encrypted model vault master key =="
ssh "$TARGET" "sudo -n bash -s -- '$DEPLOY_ROOT/clinic/backend/.env' '$GOOGLE_ADMIN_EMAIL'" <<'REMOTE_SCRIPT'
set -euo pipefail
env_file="$1"
google_admin_email="$2"
umask 077
mkdir -p "$(dirname "$env_file")"
touch "$env_file"
sed -i.bak '/^GOOGLE_ADMIN_EMAIL=/d' "$env_file"
printf 'GOOGLE_ADMIN_EMAIL=%s\n' "$google_admin_email" >> "$env_file"
rm -f "$env_file.bak"
model_vault_key="$(sed -n 's/^MODEL_SECRET_MASTER_KEY=//p' "$env_file" | tail -n 1)"
if [[ -z "$model_vault_key" || "$model_vault_key" == replace-with-64-hex-character-server-only-secret ]]; then
  model_vault_key="$(openssl rand -hex 32)"
  sed -i.bak '/^MODEL_SECRET_MASTER_KEY=/d' "$env_file"
  printf 'MODEL_SECRET_MASTER_KEY=%s\n' "$model_vault_key" >> "$env_file"
  rm -f "$env_file.bak"
elif [[ ! "$model_vault_key" =~ ^[0-9A-Fa-f]{64}$ ]]; then
  echo "MODEL_SECRET_MASTER_KEY must be a 64-character hex value" >&2
  exit 1
fi
unset model_vault_key
chown herbal-town:herbal-town "$env_file"
chmod 600 "$env_file"
REMOTE_SCRIPT

echo "== restart herbal-town-api =="
ssh "$TARGET" "sudo -n systemctl restart herbal-town-api"

echo "== wait for health =="
ssh "$TARGET" 'for i in $(seq 1 20); do
  if curl --fail --silent http://127.0.0.1:8000/health >/dev/null; then
    echo "healthy after ~${i}s"
    exit 0
  fi
  sleep 1
done
echo "herbal-town-api did not become healthy" >&2
sudo -n systemctl status herbal-town-api --no-pager >&2 || true
exit 1'

echo "== verify POST /api/town/knowledge-context on server =="
ssh "$TARGET" "curl --fail --silent --show-error \
  http://127.0.0.1:8000/api/town/knowledge-context \
  -H 'Content-Type: application/json' \
  --data '{\"scene_id\":\"classic-school\",\"keyword\":\"生姜怎么储存\"}' >/dev/null"

echo "backend deployed and verified"
