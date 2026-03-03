#!/bin/bash

echo "======================================"
echo " Validating MariaDB Galera Cluster"
echo "======================================"

# Check local node status (since this runs inside node1)
echo "--- Local Node (node1) Status ---"
mariadb -uroot -proot_pass_123 -e "SHOW STATUS LIKE 'wsrep_cluster_size';" 2>/dev/null
mariadb -uroot -proot_pass_123 -e "SHOW STATUS LIKE 'wsrep_local_state_comment';" 2>/dev/null

echo "--- Node Status Summary ---"
for node in node1 node2 node3 node-ro node4 node5; do
    echo -n "$node: "
    # Try to get the status, if it fails, it's either down or not part of galera
    RESULT=$(mariadb -h $node -uroot -proot_pass_123 -N -e "SELECT VARIABLE_VALUE FROM information_schema.global_status WHERE VARIABLE_NAME = 'wsrep_local_state_comment';" 2>/dev/null)
    if [ $? -eq 0 ] && [ ! -z "$RESULT" ]; then
        echo "$RESULT"
    else
        # Check if wsrep is even enabled
        WSREP_ON=$(mariadb -h $node -uroot -proot_pass_123 -N -e "SHOW VARIABLES LIKE 'wsrep_on';" 2>/dev/null | awk '{print $2}')
        if [ "$WSREP_ON" = "OFF" ]; then
            echo "OFF (Standalone)"
        else
            echo "Unreachable/Down"
        fi
    fi
done

echo "======================================"
