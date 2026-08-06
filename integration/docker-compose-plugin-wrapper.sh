#!/bin/sh
# Compatibility wrapper for environments where the official Compose v2 binary
# cannot be downloaded. Replace this with Docker Compose v2 when networking is
# restored. The v1 implementation still supports this project's compose file.
if [ "$1" = "docker-cli-plugin-metadata" ]; then
  printf '%s\n' '{"SchemaVersion":"0.1.0","Vendor":"Docker","Version":"1.29.2-compat","ShortDescription":"Compose compatibility wrapper"}'
  exit 0
fi
if [ "$1" = "compose" ]; then
  shift
fi
exec /Users/yguyg/.local/share/docker-compose-v1-venv/bin/docker-compose "$@"
