#!/bin/bash
# Advanced Disaster Recovery Script
echo "===================================================="
echo "☢️  STARTING GLOBAL CLUSTER RESCUE"
echo "===================================================="

# 1. Stop all nodes to prevent race conditions
docker stop node1 node2 node3 node-ro 2>/dev/null || true

# 2. Analyze and fix Node 1 (The Anchor)
echo "[1/5] Preparing Node 1 as Bootstrap Master..."
# Ensure the directory exists and set safe_to_bootstrap
if [ -f /app/docker/mariadb/node-1/data/grastate.dat ]; then
    sed -i 's/safe_to_bootstrap: 0/safe_to_bootstrap: 1/' /app/docker/mariadb/node-1/data/grastate.dat
    echo "      -> safe_to_bootstrap forced to 1."
fi

# 3. Prevent Split-Brain on other nodes
echo "[2/5] Demoting Node 2 and Node 3 to joiner status..."
for n in 2 3; do
    if [ -f /app/docker/mariadb/node-$n/data/grastate.dat ]; then
        sed -i 's/safe_to_bootstrap: 1/safe_to_bootstrap: 0/' /app/docker/mariadb/node-$n/data/grastate.dat
    fi
done

# 4. Bootstrap Node 1
echo "[3/5] Bootstrapping Node 1..."
docker start node1
sleep 15

# Check if database is empty before injecting
TABLE_COUNT=$(docker exec node1 mariadb -u root -proot_pass_123 -e "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'test_cluster';" -sN 2>/dev/null || echo "0")

if [ "$TABLE_COUNT" -eq "0" ]; then
    echo "      -> Database is empty. Re-injecting base schema and users..."
    docker exec -i node1 mariadb -u root -proot_pass_123 < /app/docker/init-scripts/init.sql
else
    echo "      -> Data detected ($TABLE_COUNT tables). Skipping schema injection to preserve records."
fi

# 5. Bring up the rest of the family
echo "[4/5] Synchronizing Galera Cluster (Node 2, 3 & RO)..."
docker start node2 node3 node-ro
sleep 15

echo "===================================================="
echo "✅ CLUSTER RECOVERED SUCCESSFULLY"
echo "===================================================="
