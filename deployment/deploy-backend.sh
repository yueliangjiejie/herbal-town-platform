#!/usr/bin/env bash
# 部署 FastAPI 后端（clinic/backend/app 代码）到生产服务器并重启 systemd 服务。
# 只同步应用代码，不触碰服务器上的 .env、.venv、数据文件。
# 用法：DEPLOY_SSH_TARGET=ubuntu@1.2.3.4 DEPLOY_ROOT=/srv/herbal-town-platform ./deployment/deploy-backend.sh
set -euo pipefail

TARGET="${DEPLOY_SSH_TARGET:?missing DEPLOY_SSH_TARGET (user@host)}"
DEPLOY_ROOT="${DEPLOY_ROOT:?missing DEPLOY_ROOT (absolute path on server)}"
BACKEND_SRC="$(cd "$(dirname "$0")/.." && pwd)/clinic/backend/app"

case "$DEPLOY_ROOT" in
  /*) ;;
  *) echo "DEPLOY_ROOT must be absolute" >&2; exit 1 ;;
esac

echo "== rsync app code to $TARGET:$DEPLOY_ROOT/clinic/backend/app =="
# 目标目录归 herbal-town 服务用户所有，远端 rsync 需经 sudo 提权写入，
# 并统一落地为 herbal-town:herbal-town，避免服务读不到文件。
rsync -az --delete \
  --rsync-path="sudo -n rsync" \
  --chown=herbal-town:herbal-town \
  --exclude '__pycache__' \
  --exclude '*.pyc' \
  "$BACKEND_SRC/" "$TARGET:$DEPLOY_ROOT/clinic/backend/app/"

ssh "$TARGET" "sudo -n chown -R herbal-town:herbal-town '$DEPLOY_ROOT/clinic/backend/app'"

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
