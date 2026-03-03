#!/bin/sh
set -eu

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
. "$SCRIPT_DIR/common.sh" "$1"

if [ "$NODE_ID" = "node1" ]; then
  # If node1 is restarted alone, allow bootstrap.
  RUNNING_PEERS="$(docker ps --filter "name=node[2-3]" --format "{{.Names}}")"
  if [ -z "$RUNNING_PEERS" ] && [ -f "$STATE_FILE" ]; then
    sed -i 's/safe_to_bootstrap: 0/safe_to_bootstrap: 1/' "$STATE_FILE" || true
  fi
elif [ -f "$STATE_FILE" ]; then
  sed -i 's/safe_to_bootstrap: 1/safe_to_bootstrap: 0/' "$STATE_FILE" || true
fi

docker start "$NODE_ID"
