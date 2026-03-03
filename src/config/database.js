const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const logger = require('./logger');

dotenv.config();

// Base configuration
const baseConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
};

// Create separate pools
const pools = {
  node1: mysql.createPool({ ...baseConfig, host: process.env.DB_HOST_NODE1, port: 3306 }),
  node2: mysql.createPool({ ...baseConfig, host: process.env.DB_HOST_NODE2, port: 3306 }),
  node3: mysql.createPool({ ...baseConfig, host: process.env.DB_HOST_NODE3, port: 3306 }),
  'node-ro': mysql.createPool({ ...baseConfig, host: process.env.DB_HOST_RO, port: 3306 }),
  'standalone-db': mysql.createPool({ ...baseConfig, host: process.env.DB_HOST_STANDALONE, port: 3306, database: 'legacy_data' }),
  'node4': mysql.createPool({ ...baseConfig, host: process.env.DB_HOST_NODE4, port: 3306 }),
  'node5': mysql.createPool({ ...baseConfig, host: process.env.DB_HOST_NODE5, port: 3306 })
};

// Aliases for legacy logic
pools.ro = pools['node-ro'];
pools.standalone = pools['standalone-db'];

/**
 * Gets a connection from Galera nodes using a simple Round-Robin/Random approach
 * with automatic failover if a node is offline.
 */
async function getGaleraConnection(targetNode = null) {
  if (targetNode && pools[targetNode]) {
    const connection = await pools[targetNode].getConnection();
    await connection.query('SELECT 1');
    return { connection, node: targetNode };
  }

  const nodes = ['node1', 'node2', 'node3'];
  
  if (!targetNode) {
    nodes.sort(() => Math.random() - 0.5);
  }

  for (const node of nodes) {
    try {
      const connection = await pools[node].getConnection();
      await connection.query('SELECT 1');
      return { connection, node };
    } catch (err) {
      if (targetNode) throw err;
      logger.warn(`Failed to connect to ${node}: ${err.message}`);
    }
  }
  throw new Error('All Galera cluster nodes are down or inaccessible.');
}

/**
 * Gets an exclusive read-only connection
 */
async function getReadOnlyConnection() {
  try {
    const connection = await pools.ro.getConnection();
    await connection.query('SELECT 1');
    return connection;
  } catch (err) {
    logger.error(`Failed to connect to RO Node: ${err.message}`);
    throw err;
  }
}

module.exports = {
  getGaleraConnection,
  getReadOnlyConnection,
  pools
};
