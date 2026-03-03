const axios = require('axios');
const API_URL = 'http://localhost:3000/api';

async function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTest(name, fn) {
  console.log(`\n🧪 RUNNING: ${name}`);
  try {
    await fn();
    console.log(`✅ PASS: ${name}`);
  } catch (err) {
    console.error(`❌ FAIL: ${name}`);
    console.error(`   Reason: ${err.message}`);
    process.exit(1);
  }
}

async function getStats() {
  const res = await axios.get(`${API_URL}/nodes/stats`);
  return res.data.stats;
}

async function waitForNode(nodeId, targetStatus = 'Synced', timeoutMs = 90000) {
    console.log(`   Waiting for ${nodeId} to reach state: ${targetStatus}...`);
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const stats = await getStats();
            const node = stats[nodeId];
            if (node && node.status === 'online') {
                if (targetStatus === 'online' || node.sync_status.includes(targetStatus)) {
                    return true;
                }
            }
        } catch (e) {}
        await wait(2000);
    }
    throw new Error(`Timeout waiting for ${nodeId}`);
}

async function startSuite() {
  console.log("==================================================");
  console.log("   GALERA POC - TARGETED SCENARIOS VERIFICATION   ");
  console.log("==================================================\n");

  await runTest("1. Single-Row Ingestion with Timestamp", async () => {
    const res = await axios.post(`${API_URL}/ingest?nodeId=node1`);
    console.log(`   Inserted: ${res.data.entry}`);
    if (!res.data.entry.match(/^\d{14}-node1$/)) throw new Error("Invalid entry format");
  });

  await runTest("2. Expansion Test: JOIN node4 and node5", async () => {
    for (const node of ['node4', 'node5']) {
        console.log(`   Joining ${node}...`);
        await axios.post(`${API_URL}/nodes/${node}/join`);
        await waitForNode(node, 'Synced');
        const stats = await getStats();
        if (stats[node].row_count !== stats.node1.row_count) throw new Error(`Sync mismatch on ${node}`);
        console.log(`   ${node} successfully joined and synced ${stats[node].row_count} rows.`);
    }
  });

  await runTest("3. Migration Test: Standalone -> Cluster", async () => {
    console.log("   Resetting cluster for clean test...");
    await axios.post(`${API_URL}/cluster/reset`);
    
    console.log("   Ingesting 5 legacy rows into standalone-db...");
    for(let i=0; i<5; i++) {
        await axios.post(`${API_URL}/ingest?nodeId=standalone-db`);
    }

    let statsBefore = await getStats();
    const legacyCount = statsBefore['standalone-db'].row_count;
    console.log(`   Standalone rows: ${legacyCount}, Cluster rows: ${statsBefore.node1.row_count}`);

    console.log("   Executing FORCED MIGRATION...");
    await axios.post(`${API_URL}/cluster/migrate-standalone`);
    await wait(3000);

    let statsAfter = await getStats();
    console.log(`   Cluster Node1 rows: ${statsAfter.node1.row_count}`);
    if (statsAfter.node1.row_count < legacyCount) throw new Error("Migration failed!");
  });

  console.log("\n==================================================");
  console.log(" ✅ ALL EXTENDED SCENARIOS PASSED SUCCESSFULLY!  ");
  console.log("==================================================");
}

startSuite();
