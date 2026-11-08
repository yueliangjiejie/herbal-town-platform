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

# HTML 响应必须带 no-transform，否则 Cloudflare 会往页面里注入 JavaScript
# Detections 脚本（Bot Fight Mode 的残留：BFM 关了也不回收）——每页 +1114B，
# 且会剥掉 HTML 的 ETag。这条闸门防止后续改 Cache-Control 时把它悄悄删掉。
# 只统计真正生效的 header 行（注释里也写着这个词，不能用裸 grep -c）。
html_no_transform="$(
  grep -cE '^[[:space:]]*header .*no-transform' "$STAGING/Caddyfile.healgardens" || true
)"
if [[ "${html_no_transform:-0}" -lt 7 ]]; then
  echo "Caddy config lost no-transform on HTML routes: ${html_no_transform:-0} < 7" >&2
  exit 1
fi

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

# ── 历史备份清理 ─────────────────────────────────────────────────────────────
# 每次发布都会留下一个完整的 dist 目录备份（dist.previous.<sha>.<ts>.<pid>，
# 失败时还有 dist.failed.*）。备份名唯一化之后这些目录不再互相覆盖，不清理会
# 持续吃磁盘 —— 所以只保留最近 KEEP_BACKUPS 个，其余删除。
#
# 三条安全约束，缺一不可：
#   1. 只允许操作 $DEPLOY_ROOT 下、且 basename 恰为 dist 的目录 —— 防止参数传错时误删别处；
#   2. 只删 basename 匹配 dist.previous.* / dist.failed.* 的条目 —— 绝不碰正在用的 dist；
#   3. 本轮刚生成的备份（$never）永不删除 —— 切换成功但随后线上校验失败时还要用它回滚。
#
# 调用点固定在脚本最末、且已在 `trap - ERR` 之后：清理失败绝不能把一次成功的发布回滚掉。
KEEP_BACKUPS="${KEEP_BACKUPS:-3}"

prune_old_backups() {
  local dir="$1" keep="$2" never="$3"
  local victim base removed=0
  # 🔴 备份是 dist 的「同级兄弟」（…/ai-town/dist.previous.xxx），不在 dist/ 里面。
  #    所以要 glob 父目录，而不是 glob "$dir" 本身 —— 后者永远匹配不到，会静默不删任何东西。
  local parent
  parent="$(dirname "$dir")"

  [[ "$dir" == "$DEPLOY_ROOT"/* ]] || { echo "prune: refuse '$dir' (outside DEPLOY_ROOT)" >&2; return 0; }
  [[ "$(basename "$dir")" == "dist" ]] || { echo "prune: refuse '$dir' (not a dist dir)" >&2; return 0; }
  [[ -n "$parent" && "$parent" != "/" ]] || { echo "prune: refuse '$dir' (no parent)" >&2; return 0; }
  [[ -d "$dir" ]] || return 0
  case "$keep" in '' | *[!0-9]*) keep=3 ;; esac

  local pattern
  for pattern in 'dist.previous.*' 'dist.failed.*'; do
    # ls -1dt 按 mtime 倒序（最新在前）；tail -n +N 跳过最新 keep 个，剩下的就是要删的
    while IFS= read -r victim; do
      [[ -n "$victim" ]] || continue
      base="$(basename "$victim")"
      case "$base" in
        dist.previous.* | dist.failed.*) ;;
        *) continue ;;
      esac
      [[ "$(dirname "$victim")" == "$parent" ]] || continue
      if [[ -n "$never" && "$victim" == "$never" ]]; then
        continue
      fi
      if rm -rf -- "$victim"; then
        removed=$((removed + 1))
        continue
      fi
      # 少数历史备份里的文件是 root 所有（早期流程用 sudo 落盘留下的），普通用户删不掉，
      # 会永久卡在那里、每次部署都报一次失败。$victim 已在上面通过全部安全闸
      # （在 $DEPLOY_ROOT 下、basename 为 dist 的同级 dist.previous.* / dist.failed.*），
      # 所以允许用 sudo -n 兜一次。sudo -n 无免密权限时立即失败，不会交互卡死；
      # 需要彻底关掉这条通道时设 PRUNE_USE_SUDO=0。
      if [[ "${PRUNE_USE_SUDO:-1}" != "0" ]] && [[ "$victim" != *".."* ]] \
        && sudo -n rm -rf -- "$victim" 2>/dev/null; then
        removed=$((removed + 1))
        echo "prune: removed $victim via sudo (root-owned leftovers)"
      else
        echo "prune: could not remove $victim" >&2
      fi
    done < <(ls -1dt "$parent"/$pattern 2>/dev/null | tail -n "+$((keep + 1))")
  done

  echo "prune: removed $removed old backup dir(s) next to $dir (keep newest $keep)"
}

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

if [[ -e "$TOWN_CURRENT" ]]; then
  mv "$TOWN_CURRENT" "$TOWN_PREVIOUS"
  # mv 不改目录 mtime（实测保留原值），而 prune 用 `ls -1dt` 按 mtime 排序选「最近」。
  # 不钉住 mtime 的话，排序反映的是「内容构建时间」而不是「第几次备份」——
  # 会把刚生成的备份误判成旧的。touch 失败不影响发布，故吞掉。
  touch "$TOWN_PREVIOUS" 2>/dev/null || true
fi
if [[ -e "$CLINIC_CURRENT" ]]; then
  mv "$CLINIC_CURRENT" "$CLINIC_PREVIOUS"
  touch "$CLINIC_PREVIOUS" 2>/dev/null || true
fi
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

# 清理历史备份（见 prune_old_backups 注释）。放在最后且已 trap - ERR：
# 这里失败只应记一笔日志，绝不能把刚成功切好的发布变成失败或回滚。
prune_old_backups "$DEPLOY_ROOT/ai-town/dist" "$KEEP_BACKUPS" "$TOWN_PREVIOUS" || true
prune_old_backups "$DEPLOY_ROOT/clinic/frontend/dist" "$KEEP_BACKUPS" "$CLINIC_PREVIOUS" || true
