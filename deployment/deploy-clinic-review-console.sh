#!/usr/bin/env bash
set -euo pipefail

TARGET="${DEPLOY_SSH_TARGET:?missing DEPLOY_SSH_TARGET}"
DEPLOY_ROOT="${DEPLOY_ROOT:?missing DEPLOY_ROOT}"
RELEASE_VERSION="${RELEASE_VERSION:?missing RELEASE_VERSION}"
CLINIC_DIST="${CLINIC_DIST:-$(cd "$(dirname "$0")/.." && pwd)/clinic/frontend/dist}"

case "$DEPLOY_ROOT" in /*) ;; *) echo "DEPLOY_ROOT must be absolute" >&2; exit 1 ;; esac
test -s "$CLINIC_DIST/index.html"
grep -q 'town-knowledge-reviews' "$CLINIC_DIST/assets/"*.js

staging="$DEPLOY_ROOT/.deploy/$RELEASE_VERSION/review-console/clinic"
current="$DEPLOY_ROOT/clinic/frontend/dist"
previous="$DEPLOY_ROOT/clinic/frontend/dist.previous.$RELEASE_VERSION"

ssh "$TARGET" "mkdir -p '$staging'"
rsync -az --delete "$CLINIC_DIST/" "$TARGET:$staging/"
ssh "$TARGET" "bash -s -- '$staging' '$current' '$previous' '$RELEASE_VERSION'" <<'REMOTE_SCRIPT'
set -euo pipefail
staging="$1"
current="$2"
previous="$3"
version="$4"
test -s "$staging/index.html"
rollback() {
  set +e
  if [[ -d "$current" ]]; then mv "$current" "$current.failed.$version"; fi
  if [[ -d "$previous" ]]; then mv "$previous" "$current"; fi
}
trap rollback ERR
if [[ -e "$current" ]]; then mv "$current" "$previous"; fi
mv "$staging" "$current"
trap - ERR
REMOTE_SCRIPT

if ! curl --fail --silent --show-error --max-time 15 "${DEPLOY_PUBLIC_URL:?missing DEPLOY_PUBLIC_URL}/clinic/town-knowledge-reviews" -o /dev/null; then
  ssh "$TARGET" "if [[ -d '$previous' ]]; then if [[ -d '$current' ]]; then mv '$current' '$current.failed.$RELEASE_VERSION'; fi; mv '$previous' '$current'; fi"
  echo "review console route verification failed; previous clinic frontend restored" >&2
  exit 1
fi
echo "review console deployed; town static pages were not switched"
