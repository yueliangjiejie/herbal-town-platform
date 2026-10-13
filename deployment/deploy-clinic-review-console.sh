#!/usr/bin/env bash
set -euo pipefail

TARGET="${DEPLOY_SSH_TARGET:?missing DEPLOY_SSH_TARGET}"
DEPLOY_ROOT="${DEPLOY_ROOT:?missing DEPLOY_ROOT}"
RELEASE_VERSION="${RELEASE_VERSION:?missing RELEASE_VERSION}"
CLINIC_DIST="${CLINIC_DIST:-$(cd "$(dirname "$0")/.." && pwd)/clinic/frontend/dist}"

case "$DEPLOY_ROOT" in /*) ;; *) echo "DEPLOY_ROOT must be absolute" >&2; exit 1 ;; esac
test -s "$CLINIC_DIST/index.html"
grep -q 'town-knowledge-reviews' "$CLINIC_DIST/assets/"*.js

# 备份名必须唯一：deploy-on-server.sh 也切换同一个 clinic/frontend/dist，且同样按
# RELEASE_VERSION 命名备份。两者用同名备份时，`mv A B` 会「嵌套进 B」而不是覆盖，
# 对方下一次切换再 mv 就会撞上 "Directory not empty" → 触发回滚 → 站点退回旧发布
# （2026-10-13 生产事故的直接成因）。见 deploy-on-server.sh 顶部注释。
SUFFIX="$(date -u +%Y%m%dT%H%M%SZ).$$"
staging="$DEPLOY_ROOT/.deploy/$RELEASE_VERSION/review-console/clinic"
current="$DEPLOY_ROOT/clinic/frontend/dist"
previous="$DEPLOY_ROOT/clinic/frontend/dist.previous.$RELEASE_VERSION.$SUFFIX"

ssh "$TARGET" "mkdir -p '$staging'"
rsync -az --delete "$CLINIC_DIST/" "$TARGET:$staging/"
ssh "$TARGET" "bash -s -- '$staging' '$current' '$previous' '$RELEASE_VERSION' '$DEPLOY_ROOT' '$SUFFIX'" <<'REMOTE_SCRIPT'
set -euo pipefail
staging="$1"
current="$2"
previous="$3"
version="$4"
deploy_root="$5"
suffix="$6"
test -s "$staging/index.html"

hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}
want_sha="$(hash_file "$staging/index.html")"

rollback() {
  echo "!! review console switch failed; rolling back to the previous clinic frontend" >&2
  set +e
  if [[ -d "$current" ]]; then mv "$current" "$current.failed.$version.$suffix"; fi
  if [[ -d "$previous" ]]; then mv "$previous" "$current"; fi
}
# 回滚之后必须以失败退出：rollback 里的 set +e 会关掉 errexit，只挂 rollback
# 会让脚本继续跑完并打印成功（假绿）。
trap 'rollback; exit 1' ERR

# 与 deploy-on-server.sh 共用同一把锁，避免两个 job 并发切换同一个 clinic 目录。
lock_file="$deploy_root/.deploy/.switch.lock"
mkdir -p "$(dirname "$lock_file")"
exec 9>>"$lock_file"
if command -v flock >/dev/null 2>&1; then
  flock -w 600 9 || { echo "another release switch is holding $lock_file; aborting" >&2; exit 1; }
fi

if [[ -e "$current" ]]; then
  mv "$current" "$previous"
  # 钉住备份目录 mtime（mv 保留原 mtime）→ 让 deploy-on-server.sh 的保留策略
  # 按「第几次备份」而不是「内容构建时间」排序。清理统一由 deploy-on-server.sh
  # 的 prune_old_backups 负责：两个 job 切的是同一个 clinic 目录，清理点只留一处。
  touch "$previous" 2>/dev/null || true
fi
mv "$staging" "$current"

# 逐字节确认切换真的生效，杜绝「报成功但目录里还是旧的」。
# 注意：bash 的 ERR trap 不会被显式 exit 触发，所以这里必须自己调 rollback，
# 否则目录会停在半切换状态。
got_sha="$(hash_file "$current/index.html")"
if [[ "$got_sha" != "$want_sha" ]]; then
  echo "content mismatch after switch: clinic/index.html: want $want_sha got $got_sha" >&2
  rollback
  exit 1
fi
trap - ERR
REMOTE_SCRIPT

if ! curl --fail --silent --show-error --max-time 15 "${DEPLOY_PUBLIC_URL:?missing DEPLOY_PUBLIC_URL}/clinic/town-knowledge-reviews" -o /dev/null; then
  ssh "$TARGET" "if [[ -d '$previous' ]]; then if [[ -d '$current' ]]; then mv '$current' '$current.failed.$RELEASE_VERSION.$SUFFIX'; fi; mv '$previous' '$current'; fi"
  echo "review console route verification failed; previous clinic frontend restored" >&2
  exit 1
fi
echo "review console deployed; town static pages were not switched"
