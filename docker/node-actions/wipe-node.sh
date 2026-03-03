#!/bin/sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
. "$SCRIPT_DIR/common.sh" "$1"

docker kill "$NODE_ID" >/dev/null 2>&1 || true
find "$BASE_DIR/data" -mindepth 1 -delete
