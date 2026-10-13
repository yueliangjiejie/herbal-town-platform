#!/usr/bin/env bash
set -euo pipefail

DEPLOY_ROOT="${1:?missing deploy root}"
VERSION="${2:?missing release version}"
CADDY_CONFIG="${3:?missing caddy config path}"
STAGING="$DEPLOY_ROOT/.deploy/$VERSION"
TOWN_CURRENT="$DEPLOY_ROOT/ai-town/dist"
CLINIC_CURRENT="$DEPLOY_ROOT/clinic/frontend/dist"

# 备份名必须唯一，不能只用 RELEASE_VERSION：
#   1. 同一版本会被重跑（gh run rerun --failed），固定名第二次就撞上；
#   2. deploy-clinic-review-console.sh 也切 clinic/frontend/dist，同样按版本号命名。
# 一旦 `mv A B` 的目标 B 已存在且非空，mv 不会覆盖而是「拒绝」或「嵌套进 B」，
# 随后 ERR trap 回滚把上一版搬回 dist —— 而回滚里的 set +e 会关掉 errexit，
# 脚本继续跑完并打印 "deployed release"，形成假绿（2026-10-13 生产事故）。
SUFFIX="$(date -u +%Y%m%dT%H%M%SZ).$$"
TOWN_PREVIOUS="$DEPLOY_ROOT/ai-town/dist.previous.$VERSION.$SUFFIX"
CLINIC_PREVIOUS="$DEPLOY_ROOT/clinic/frontend/dist.previous.$VERSION.$SUFFIX"
CONFIG_BACKUP="$CADDY_CONFIG.previous.$VERSION.$SUFFIX"
LOCK_FILE="$DEPLOY_ROOT/.deploy/.switch.lock"

case "$DEPLOY_ROOT" in
  /*) ;;
  *) echo "deploy root must be absolute" >&2; exit 1 ;;
esac
case "$CADDY_CONFIG" in
  /*) ;;
  *) echo "caddy config path must be absolute" >&2; exit 1 ;;
esac

if [[ ! -d "$STAGING/town" || ! -d "$STAGING/clinic" || ! -f "$STAGING/Caddyfile.healgardens" ]]; then
  echo "incomplete staging release: $STAGING" >&2
  exit 1
fi

grep -Fq "root * $TOWN_CURRENT" "$STAGING/Caddyfile.healgardens" || {
  echo "Caddy town root does not match DEPLOY_ROOT: $TOWN_CURRENT" >&2
  exit 1
}
grep -Fq "root * $CLINIC_CURRENT" "$STAGING/Caddyfile.healgardens" || {
  echo "Caddy clinic root does not match DEPLOY_ROOT: $CLINIC_CURRENT" >&2
  exit 1
}

# 切换前先取内容指纹：切换后逐字节核对，杜绝「报成功但线上还是上一版」。
hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}
TOWN_SHA="$(hash_file "$STAGING/town/index.html")"
CLINIC_SHA="$(hash_file "$STAGING/clinic/index.html")"

rollback() {
  echo "!! release switch failed; rolling back to the previous release" >&2
  set +e
  if [[ -d "$TOWN_CURRENT" ]]; then mv "$TOWN_CURRENT" "$TOWN_CURRENT.failed.$VERSION.$SUFFIX"; fi
  if [[ -d "$CLINIC_CURRENT" ]]; then mv "$CLINIC_CURRENT" "$CLINIC_CURRENT.failed.$VERSION.$SUFFIX"; fi
  if [[ -d "$TOWN_PREVIOUS" ]]; then mv "$TOWN_PREVIOUS" "$TOWN_CURRENT"; fi
  if [[ -d "$CLINIC_PREVIOUS" ]]; then mv "$CLINIC_PREVIOUS" "$CLINIC_CURRENT"; fi
  if [[ -f "$CONFIG_BACKUP" ]]; then sudo -n install -m 0644 "$CONFIG_BACKUP" "$CADDY_CONFIG"; fi
  sudo -n caddy reload --config "$CADDY_CONFIG" --adapter caddyfile >/dev/null 2>&1 || true
}

# 关键：回滚之后必须让脚本以失败退出。原实现只挂 rollback，而 rollback 内部的
# `set +e` 会关掉 errexit，脚本于是继续执行后面的 mv / caddy reload 并打印成功 —— 假绿。
trap 'rollback; exit 1' ERR

# 串行化：deploy-clinic-review-console.sh 与本文都会切换 clinic/frontend/dist。
# 两个 job 并发时，会在「移走旧目录」与「放上新目录」之间留下根目录缺失窗口，
# 让紧随其后的线上校验拿到 404（2026-10-13 那次的 404 就是这么来的）。
mkdir -p "$(dirname "$LOCK_FILE")"
exec 9>>"$LOCK_FILE"
if command -v flock >/dev/null 2>&1; then
  flock -w 600 9 || { echo "another release switch is holding $LOCK_FILE; aborting" >&2; exit 1; }
fi

if [[ -e "$TOWN_CURRENT" ]]; then mv "$TOWN_CURRENT" "$TOWN_PREVIOUS"; fi
if [[ -e "$CLINIC_CURRENT" ]]; then mv "$CLINIC_CURRENT" "$CLINIC_PREVIOUS"; fi
mv "$STAGING/town" "$TOWN_CURRENT"
mv "$STAGING/clinic" "$CLINIC_CURRENT"

assert_switched() {
  local file="$1" want="$2" label="$3"
  if [[ ! -s "$file" ]]; then
    echo "missing after switch: $label ($file)" >&2
    return 1
  fi
  local got
  got="$(hash_file "$file")"
  if [[ "$got" != "$want" ]]; then
    echo "content mismatch after switch: $label ($file): want $want got $got" >&2
    return 1
  fi
}
assert_switched "$TOWN_CURRENT/index.html" "$TOWN_SHA" "town/index.html"
assert_switched "$CLINIC_CURRENT/index.html" "$CLINIC_SHA" "clinic/index.html"

if [[ -f "$CADDY_CONFIG" ]]; then sudo -n cp -a "$CADDY_CONFIG" "$CONFIG_BACKUP"; fi
sudo -n install -m 0644 "$STAGING/Caddyfile.healgardens" "$CADDY_CONFIG"

sudo -n caddy validate --config "$CADDY_CONFIG" --adapter caddyfile
sudo -n caddy reload --config "$CADDY_CONFIG" --adapter caddyfile

trap - ERR
echo "deployed release $VERSION (town $TOWN_SHA, clinic $CLINIC_SHA)"
