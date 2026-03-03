const axios = require('axios');

const API_BASE = process.env.API_BASE || 'http://localhost:3000/api';
const INITIAL_RW = ['node1', 'node2', 'node3'];
const EXPANSION_RW = ['node4', 'node5'];
const RO_NODE = 'node-ro';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runStep(name, fn) {
  process.stdout.write(`\n[STEP] ${name}\n`);
  await fn();
  process.stdout.write(`[OK] ${name}\n`);
}

async function apiGet(path) {
  const response = await axios.get(`${API_BASE}${path}`);
  return response.data;
}

async function apiPost(path) {
  const response = await axios.post(`${API_BASE}${path}`);
  return response.data;
}

async function getStats() {
  const payload = await apiGet('/nodes/stats');
  return payload.stats;
}

function onlineNodes(stats, nodeIds) {
  return nodeIds.filter((nodeId) => stats[nodeId] && stats[nodeId].status === 'online');
}

function assertEqualCounts(stats, nodeIds, label) {
  const counts = nodeIds.map((nodeId) => ({ nodeId, value: stats[nodeId].row_count }));
  const first = counts[0].value;
  const mismatch = counts.find((entry) => entry.value !== first);
  if (mismatch) {
    throw new Error(`${label}: row_count mismatch -> ${JSON.stringify(counts)}`);
  }
}

async function waitForSync(nodeIds, timeoutMs = 180000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const stats = await getStats();
    const allReady = nodeIds.every((nodeId) => {
      const node = stats[nodeId];
      return node && node.status === 'online' && node.sync_status.includes('Synced');
    });
    if (allReady) return;
    await wait(3000);
  }
  throw new Error(`Timeout waiting for nodes to sync: ${nodeIds.join(', ')}`);
}

async function waitForRecovery(nodeId, timeoutMs = 180000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const stats = await getStats();
    const node = stats[nodeId];
    if (node && node.status === 'online' && (node.sync_status.includes('Synced') || node.sync_status.includes('Donor/Desynced'))) {
      return;
    }
    await wait(3000);
  }
  throw new Error(`Timeout waiting recovery on ${nodeId}`);
}

async function ingestOn(nodeId, count = 1) {
  await apiPost(`/ingest?nodeId=${nodeId}&count=${count}`);
}

async function verifyReplication(nodeIds, includeRo = true, label = 'replication check') {
  const stats = await getStats();
  const onlineRw = onlineNodes(stats, nodeIds);
  if (onlineRw.length < 2) {
    throw new Error(`${label}: not enough online RW nodes (${onlineRw.join(', ')})`);
  }

  assertEqualCounts(stats, onlineRw, label);

  if (includeRo) {
    const roCount = stats[RO_NODE]?.row_count;
    const rwCount = stats[onlineRw[0]].row_count;
    if (roCount !== rwCount) {
      throw new Error(`${label}: RO mismatch rw=${rwCount} ro=${roCount}`);
    }
  }
}

async function verifyJoinOneShot(nodeId) {
  await apiPost(`/nodes/${nodeId}/join`);
  await waitForRecovery(nodeId);
  let failedAsExpected = false;
  try {
    await apiPost(`/nodes/${nodeId}/join`);
  } catch (error) {
    if (error.response && error.response.status === 409) {
      failedAsExpected = true;
    }
  }
  if (!failedAsExpected) {
    throw new Error(`join one-shot was not enforced for ${nodeId}`);
  }
}

async function recoverScenario(nodeId, action, allRwNodes) {
  await runStep(`${action.toUpperCase()} on ${nodeId}`, async () => {
    await apiPost(`/nodes/${nodeId}/${action}`);
    await wait(4000);

    const writer = allRwNodes.find((candidate) => candidate !== nodeId);
    await ingestOn(writer, 3);

    await apiPost(`/nodes/${nodeId}/start`);
    await waitForRecovery(nodeId);
    await waitForSync(allRwNodes);
    await verifyReplication(allRwNodes, true, `${action} recovery ${nodeId}`);
  });
}

async function main() {
  process.stdout.write('=== LAB VERIFICATION SUITE ===\n');

  await runStep('Reset cluster tables', async () => {
    await apiPost('/cluster/reset');
    await wait(1000);
  });

  await runStep('Initial replication on 3 RW nodes + RO', async () => {
    for (const nodeId of INITIAL_RW) {
      await ingestOn(nodeId, 2);
    }
    await waitForSync(INITIAL_RW);
    await wait(2000);
    await verifyReplication(INITIAL_RW, true, 'initial 3-node replication');
  });

  await runStep('Join node4 and node5 with one-shot semantics', async () => {
    await verifyJoinOneShot('node4');
    await verifyJoinOneShot('node5');
    await waitForSync([...INITIAL_RW, ...EXPANSION_RW]);
  });

  const allRw = [...INITIAL_RW, ...EXPANSION_RW];

  await runStep('Replication on 5 RW nodes + RO after expansion', async () => {
    for (const nodeId of allRw) {
      await ingestOn(nodeId, 2);
    }
    await waitForSync(allRw);
    await wait(3000);
    await verifyReplication(allRw, true, 'post-expansion replication');
  });

  for (const nodeId of allRw) {
    await recoverScenario(nodeId, 'stop', allRw);
  }

  for (const nodeId of allRw) {
    await recoverScenario(nodeId, 'crash', allRw);
  }

  for (const nodeId of allRw) {
    await recoverScenario(nodeId, 'wipe', allRw);
  }

  await runStep('Standalone to cluster migration', async () => {
    await apiPost('/cluster/reset');
    await wait(1500);

    await ingestOn('standalone-db', 10);
    const before = await getStats();
    const standaloneCount = before['standalone-db'].row_count;
    if (standaloneCount < 10) {
      throw new Error(`standalone preload failed count=${standaloneCount}`);
    }

    await apiPost('/cluster/migrate-standalone');
    await wait(5000);

    await waitForSync(allRw);
    const after = await getStats();
    const clusterCount = after.node1.row_count;
    if (clusterCount < standaloneCount) {
      throw new Error(`migration count mismatch standalone=${standaloneCount} cluster=${clusterCount}`);
    }
    await verifyReplication(allRw, true, 'migration final replication');
  });

  process.stdout.write('\n=== ALL LAB SCENARIOS PASSED ===\n');
}

main().catch((error) => {
  process.stderr.write(`\n[FAIL] ${error.message}\n`);
  process.exit(1);
});
