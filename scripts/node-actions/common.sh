#!/bin/sh
set -eu

NODE_ID="${1:-}"

if [ -z "$NODE_ID" ]; then
  echo "Missing node id" >&2
  exit 2
fi

is_valid_node() {
  case "$1" in
    node1|node2|node3|node4|node5|node-ro|standalone-db) return 0 ;;
    *) return 1 ;;
  esac
}

if ! is_valid_node "$NODE_ID"; then
  echo "Unsupported node id: $NODE_ID" >&2
  exit 2
fi

folder_name() {
  case "$1" in
    standalone-db) echo "standalone" ;;
    node-ro) echo "node-ro" ;;
    node1|node2|node3|node4|node5) echo "node-${1#node}" ;;
  esac
}

NODE_FOLDER="$(folder_name "$NODE_ID")"
BASE_DIR="/app/docker/mariadb/$NODE_FOLDER"
CONFIG_FILE="$BASE_DIR/config/my.cnf"
STATE_FILE="$BASE_DIR/data/grastate.dat"
