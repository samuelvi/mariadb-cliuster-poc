const express = require('express');
const cors = require('cors');
const { exec, execFile } = require('child_process');
const util = require('util');
const fs = require('fs').promises;
const path = require('path');
const { getGaleraConnection, getReadOnlyConnection, pools } = require('./config/database');
const logger = require('./config/logger');

const execPromise = util.promisify(exec);
const execFilePromise = util.promisify(execFile);
const app = express();
const ROOT_DIR = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const SCRIPTS_DIR = path.join(ROOT_DIR, 'scripts');
const NODE_ACTIONS_DIR = path.join(SCRIPTS_DIR, 'node-actions');
const CLUSTER_SCRIPTS_DIR = path.join(SCRIPTS_DIR, 'cluster');
const NODE_ACTION_SCRIPTS = {
  start: 'start-node.sh',
  stop: 'stop-node.sh',
  crash: 'crash-node.sh',
  wipe: 'wipe-node.sh',
  join: 'join-node.sh'
};

app.use(cors());
app.use(express.json());

// Helper to map Container Name to Local Folder Name
const getFolderName = (nodeId) => {
  if (nodeId === 'standalone-db') return 'standalone';
  if (nodeId === 'node-ro') return 'node-ro';
  if (nodeId.match(/^node[1-5]$/)) return `node-${nodeId.slice(-1)}`; // node1->node-1, node4->node-4, node5->node-5
  return nodeId;
};

// Format Date as YmdHis
const getFormattedDate = () => {
  const d = new Date();
  return d.getFullYear() +
    ('0' + (d.getMonth() + 1)).slice(-2) +
    ('0' + d.getDate()).slice(-2) +
    ('0' + d.getHours()).slice(-2) +
    ('0' + d.getMinutes()).slice(-2) +
    ('0' + d.getSeconds()).slice(-2);
};

const isJoinableExpansionNode = (nodeId) => nodeId === 'node4' || nodeId === 'node5';

const getPublicMarkdownFiles = async () => {
  const result = ['README.md'];
  const stack = [DOCS_DIR];

  while (stack.length > 0) {
    const currentDir = stack.pop();
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const absolutePath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        stack.push(absolutePath);
        continue;
      }

      if (entry.isFile() && entry.name.endsWith('.md')) {
        result.push(path.relative(ROOT_DIR, absolutePath));
      }
    }
  }

  return result.sort((a, b) => a.localeCompare(b));
};

// 1. Healthcheck
app.get('/health', async (req, res) => {
  try {
    const roConn = await getReadOnlyConnection();
    await roConn.release();
    res.json({ status: 'OK', message: 'Node.js API online and connected to DB' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', error: err.message });
  }
});

// 2. Data Ingestion (1 row at a time with Timestamp-NodeID)
app.post('/api/ingest', async (req, res) => {
  const targetNode = req.query.nodeId;
  const count = Number.parseInt(req.query.count || '1', 10);
  const ingestionCount = Number.isFinite(count) && count > 0 ? Math.min(count, 500) : 1;
  let connInfo;
  
  try {
    // Only standalone-db uses legacy_data. node-ro is part of the cluster.
    const dbToUse = targetNode === 'standalone-db' ? 'legacy_data' : 'test_cluster';
    
    connInfo = await getGaleraConnection(targetNode);
    const { connection, node } = connInfo;
    
    await connection.query(`USE ${dbToUse}`);
    let lastEntryName = null;
    for (let i = 0; i < ingestionCount; i += 1) {
      const timestamp = getFormattedDate();
      const entryName = `${timestamp}-${node}-${i + 1}`;
      const email = `user_${Date.now()}_${i}@test.com`;
      await connection.query(
        'INSERT INTO users (name, email, age, city, node_created) VALUES (?, ?, ?, ?, ?)',
        [entryName, email, Math.floor(Math.random() * 60) + 18, 'Test City', node]
      );
      lastEntryName = entryName;
    }
    
    connection.release();
    res.json({ success: true, node_used: node, count: ingestionCount, entry: lastEntryName });
  } catch (error) {
    if (connInfo && connInfo.connection) connInfo.connection.release();
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Galera Cluster Status
app.get('/api/cluster/status', async (req, res) => {
  let connInfo;
  try {
    connInfo = await getGaleraConnection();
    const [rows] = await connInfo.connection.query("SHOW STATUS LIKE 'wsrep_%';");
    connInfo.connection.release();
    const status = {};
    rows.forEach(row => {
      if (['wsrep_cluster_size', 'wsrep_local_state_comment', 'wsrep_ready'].includes(row.Variable_name)) {
        status[row.Variable_name] = row.Value;
      }
    });
    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3.5 Reset Database
app.post('/api/cluster/reset', async (req, res) => {
  let connInfo;
  try {
    connInfo = await getGaleraConnection();
    const { connection } = connInfo;
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('TRUNCATE TABLE users');
    await connection.query('TRUNCATE TABLE audit_events');
    await connection.query('TRUNCATE TABLE audit_galera_status');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    connection.release();
    res.json({ success: true });
  } catch (error) {
    if (connInfo && connInfo.connection) connInfo.connection.release();
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3.6 Disaster Recovery
app.post('/api/cluster/recover', async (req, res) => {
  try {
    await execPromise(`bash ${path.join(CLUSTER_SCRIPTS_DIR, 'disaster-recovery.sh')}`);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3.7 Migrate Standalone to Cluster (Robust version)
app.post('/api/cluster/migrate-standalone', async (req, res) => {
  try {
    logger.info('[MIGRATION] Starting legacy data migration...');
    
    // 1. Dump legacy data to a temp file
    const dumpCmd = `mariadb-dump -h standalone-db -u root -proot_pass_123 --no-create-db --databases legacy_data > /tmp/legacy.sql`;
    try {
        await execPromise(dumpCmd);
    } catch (e) {
        logger.error('[MIGRATION ERROR] Dump failed:', e.message);
        throw new Error(`Dump failed: ${e.message}`);
    }
    
    // 2. Adjust schema name in the SQL file (from legacy_data to test_cluster)
    await execPromise(`sed -i 's/legacy_data/test_cluster/g' /tmp/legacy.sql`);
    
    // 3. Inject into node1 (Galera Master)
    const injectCmd = `mariadb -h node1 -u root -proot_pass_123 test_cluster < /tmp/legacy.sql`;
    try {
        await execPromise(injectCmd);
    } catch (e) {
        logger.error('[MIGRATION ERROR] Injection failed:', e.message);
        throw new Error(`Injection failed: ${e.message}`);
    }
    
    // 4. Cleanup
    await execPromise(`rm /tmp/legacy.sql`);
    
    logger.info('[MIGRATION] Migration successful.');
    res.json({ success: true, message: 'Migration completed successfully' });
  } catch (error) {
    logger.error('[MIGRATION ERROR] Final failure:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. List Users
app.get('/api/users', async (req, res) => {
  try {
    const roConn = await getReadOnlyConnection();
    const [rows] = await roConn.query('SELECT * FROM users ORDER BY id DESC LIMIT 50');
    roConn.release();
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. Detailed Stats per Node
app.get('/api/nodes/stats', async (req, res) => {
  const nodeIds = ['node1', 'node2', 'node3', 'node4', 'node5', 'node-ro', 'standalone-db'];
  const stats = {};

  for (const id of nodeIds) {
    const folderName = getFolderName(id);
    let isGaleraEnabled = false;
    let runtimeWsrepOn = null;
    try {
      // Check config file even if node is down
      const { stdout: configContent } = await execPromise(`cat /app/docker/mariadb/${folderName}/config/my.cnf 2>/dev/null || echo ""`);
      isGaleraEnabled = configContent.includes('wsrep_on=ON');
    } catch (e) {}

    try {
      const { stdout } = await execPromise(`docker inspect -f '{{.State.Running}}' ${id} 2>/dev/null || echo "false"`);
      const isRunning = stdout.trim() === 'true';

      if (!isRunning) {
        stats[id] = { 
          status: 'offline', 
          row_count: 0, 
          sync_status: isGaleraEnabled ? 'Down' : 'OFF (Standalone)', 
          is_galera: isGaleraEnabled,
          can_join: isJoinableExpansionNode(id) && !isGaleraEnabled,
          data: [] 
        };
        continue;
      }

      const dbToUse = id === 'standalone-db' ? 'legacy_data' : 'test_cluster';
      const [countRows] = await pools[id].query(`SELECT COUNT(*) as count FROM ${dbToUse}.users`);
      const [dataRows] = await pools[id].query(`SELECT id, name, email FROM ${dbToUse}.users ORDER BY id DESC LIMIT 5`);
      
      let syncStatus = 'N/A';
      if (id.startsWith('node') && id !== 'node-ro') {
        const [onRows] = await pools[id].query("SHOW VARIABLES LIKE 'wsrep_on'");
        runtimeWsrepOn = onRows[0]?.Value || null;
        if (runtimeWsrepOn === 'OFF') {
          syncStatus = 'OFF (Standalone)';
        } else {
          const [statusRows] = await pools[id].query("SHOW STATUS LIKE 'wsrep_local_state_comment'");
          syncStatus = statusRows[0]?.Value || 'Unknown';
        }
      } else if (id === 'node-ro') {
        const [statusRows] = await pools[id].query("SHOW STATUS LIKE 'wsrep_local_state_comment'");
        syncStatus = `(RO) ${statusRows[0]?.Value || 'Synced'}`;
      } else if (id === 'standalone-db') {
        syncStatus = 'Standalone';
      }

      const canJoin = isJoinableExpansionNode(id) && (runtimeWsrepOn === null ? !isGaleraEnabled : runtimeWsrepOn === 'OFF');
      stats[id] = { 
        status: 'online', 
        row_count: countRows[0].count, 
        sync_status: syncStatus,
        is_galera: isGaleraEnabled || (syncStatus !== 'OFF (Standalone)' && syncStatus !== 'Standalone'),
        can_join: canJoin,
        data: dataRows 
      };
    } catch (err) {
      stats[id] = { 
        status: 'online', 
        row_count: 0, 
        sync_status: 'Connecting...', 
        is_galera: isGaleraEnabled,
        can_join: isJoinableExpansionNode(id) && !isGaleraEnabled,
        data: [], 
        error: err.message 
      };
    }
  }

  let audit = [];
  try {
    const [auditRows] = await pools.ro.query('SELECT * FROM audit_events ORDER BY id DESC LIMIT 30');
    audit = auditRows;
  } catch (e) {}

  res.json({ success: true, stats, audit });
});

// 6. Node Control Endpoint
app.post('/api/nodes/:nodeId/:action', async (req, res) => {
  const { nodeId, action } = req.params;
  const validActions = ['stop', 'crash', 'start', 'wipe', 'join'];
  if (!validActions.includes(action)) return res.status(400).json({ error: 'Invalid action' });

  try {
    if (action === 'join') {
      if (!isJoinableExpansionNode(nodeId)) {
        return res.status(400).json({ error: 'Join is only supported for node4 and node5' });
      }
    }

    const scriptName = NODE_ACTION_SCRIPTS[action];
    const scriptPath = path.join(NODE_ACTIONS_DIR, scriptName);
    try {
      await execFilePromise('sh', [scriptPath, nodeId]);
    } catch (error) {
      // One-shot join contract: if already joined, return conflict.
      if (action === 'join' && (error.stderr || '').includes('already joined')) {
        return res.status(409).json({ success: false, error: 'Node already joined' });
      }

      throw error;
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 7. Docs
app.get('/api/docs', async (req, res) => {
  try {
    const files = await getPublicMarkdownFiles();
    res.json({ success: true, files });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/docs/:filename(*)', async (req, res) => {
  const requestedPath = req.params.filename;

  try {
    const safeFiles = await getPublicMarkdownFiles();
    if (!safeFiles.includes(requestedPath)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const filePath = path.join(ROOT_DIR, requestedPath);
    const content = await fs.readFile(filePath, 'utf8');
    res.json({ success: true, filename: requestedPath, content });
  } catch (error) {
    res.status(404).json({ error: 'File not found' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => logger.info(`Server running on port ${PORT}`));
