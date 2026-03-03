#!/bin/bash
set -e

NODE=$1
MYSQL_CMD="mysql -uroot -proot_pass_123 -e"

if [ "$NODE" = "node-ro" ]; then
    # RO node only needs to respond to basic commands to be "healthy"
    $MYSQL_CMD "SELECT 1" > /dev/null 2>&1
    exit $?
else
    # Galera nodes must be synchronized
    STATUS=$($MYSQL_CMD "SHOW STATUS LIKE 'wsrep_local_state_comment';" | grep wsrep_local_state_comment | awk '{print $2}')
    if [ "$STATUS" = "Synced" ] || [ "$STATUS" = "Donor/Desynced" ]; then
        exit 0
    else
        exit 1
    fi
fi
