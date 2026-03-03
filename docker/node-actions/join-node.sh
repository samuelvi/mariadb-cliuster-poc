#!/bin/sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
. "$SCRIPT_DIR/common.sh" "$1"

case "$NODE_ID" in
  node4|node5) ;;
  *)
    echo "Join is only allowed for node4 and node5" >&2
    exit 2
    ;;
esac

if ! grep -q 'wsrep_on=OFF' "$CONFIG_FILE"; then
  echo "Node already joined or wsrep_on already ON" >&2
  exit 3
fi

sed -i 's/wsrep_on=OFF/wsrep_on=ON/' "$CONFIG_FILE"
if [ -f "$STATE_FILE" ]; then
  sed -i 's/safe_to_bootstrap: 1/safe_to_bootstrap: 0/' "$STATE_FILE" || true
fi

docker restart "$NODE_ID"
