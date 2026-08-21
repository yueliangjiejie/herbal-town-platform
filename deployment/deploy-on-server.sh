#!/usr/bin/env bash
set -euo pipefail

DEPLOY_ROOT="${1:?missing deploy root}"
VERSION="${2:?missing release version}"
CADDY_CONFIG="${3:?missing caddy config path}"
STAGING="$DEPLOY_ROOT/.deploy/$VERSION"
TOWN_CURRENT="$DEPLOY_ROOT/ai-town/dist"
CLINIC_CURRENT="$DEPLOY_ROOT/clinic/frontend/dist"
TOWN_PREVIOUS="$DEPLOY_ROOT/ai-town/dist.previous.$VERSION"
CLINIC_PREVIOUS="$DEPLOY_ROOT/clinic/frontend/dist.previous.$VERSION"
CONFIG_BACKUP="$CADDY_CONFIG.previous.$VERSION"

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

rollback() {
  set +e
  if [[ -d "$TOWN_CURRENT" ]]; then mv "$TOWN_CURRENT" "$TOWN_CURRENT.failed.$VERSION"; fi
  if [[ -d "$CLINIC_CURRENT" ]]; then mv "$CLINIC_CURRENT" "$CLINIC_CURRENT.failed.$VERSION"; fi
  if [[ -d "$TOWN_PREVIOUS" ]]; then mv "$TOWN_PREVIOUS" "$TOWN_CURRENT"; fi
  if [[ -d "$CLINIC_PREVIOUS" ]]; then mv "$CLINIC_PREVIOUS" "$CLINIC_CURRENT"; fi
  if [[ -f "$CONFIG_BACKUP" ]]; then sudo -n install -m 0644 "$CONFIG_BACKUP" "$CADDY_CONFIG"; fi
  sudo -n caddy reload --config "$CADDY_CONFIG" --adapter caddyfile >/dev/null 2>&1 || true
}

trap rollback ERR

if [[ -e "$TOWN_CURRENT" ]]; then mv "$TOWN_CURRENT" "$TOWN_PREVIOUS"; fi
if [[ -e "$CLINIC_CURRENT" ]]; then mv "$CLINIC_CURRENT" "$CLINIC_PREVIOUS"; fi
mv "$STAGING/town" "$TOWN_CURRENT"
mv "$STAGING/clinic" "$CLINIC_CURRENT"

if [[ -f "$CADDY_CONFIG" ]]; then sudo -n cp -a "$CADDY_CONFIG" "$CONFIG_BACKUP"; fi
sudo -n install -m 0644 "$STAGING/Caddyfile.healgardens" "$CADDY_CONFIG"

sudo -n caddy validate --config "$CADDY_CONFIG" --adapter caddyfile
sudo -n caddy reload --config "$CADDY_CONFIG" --adapter caddyfile

trap - ERR
echo "deployed release $VERSION"
