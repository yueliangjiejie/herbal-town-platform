#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODEL_PROVIDER=zhipu exec "$script_dir/set-deepseek-key.sh"
