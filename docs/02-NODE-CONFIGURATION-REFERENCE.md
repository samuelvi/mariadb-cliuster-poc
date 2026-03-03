# Node Configuration Reference Guide

This document provides a professional breakdown of the MariaDB and Galera configuration parameters used in this Proof of Concept (PoC). Each parameter is selected to guarantee 100% synchronization and maximum resilience.

---

## 1. Core MySQL/MariaDB Parameters
These settings apply to all nodes (Galera, Standalone, and Extension) to ensure basic compatibility and performance.

| Parameter | Value | Rationale |
| :--- | :--- | :--- |
| `server-id` | Unique (1-100) | Required for binary logging and identifying each node in a replication topology. |
| `bind-address` | `0.0.0.0` | Allows the database to accept connections from any network interface (required for Docker inter-container communication). |
| `binlog_format` | `ROW` | **Mandatory for Galera.** It records actual data changes in the binary log instead of SQL statements, preventing non-deterministic errors. |
| `innodb_autoinc_lock_mode` | `2` | **Mandatory for Galera.** Enables "interleaved" lock mode, which prevents auto-increment gaps and deadlocks during concurrent multi-master writes. |
| `max_connections` | `1000` | Ensures the cluster can handle high-concurrency traffic simulations without rejecting connections. |

---

## 2. Galera Cluster Parameters (`[galera]` section)
These parameters govern the synchronous replication and self-healing logic.

| Parameter | Rationale |
| :--- | :--- |
| `wsrep_on` | Toggles Galera replication. Set to `ON` for core nodes and `OFF` for expansion nodes initially. |
| `wsrep_cluster_name` | All nodes must share the same name (`galera_cluster`) to be recognized as part of the same logical cluster. |
| `wsrep_cluster_address` | The list of node IP/hostnames (`gcomm://...`). It tells a new node where to find its peers to join the cluster. |
| `wsrep_provider` | Path to the Galera library. It enables the Write-Set Replication API. |
| `wsrep_sst_method` | We use `mariabackup`. It is a non-blocking method for full state snapshots (SST), allowing the "Donor" node to stay online while a "Joiner" clones its data. |
| `wsrep_provider_options` | `gcache.size=1G`: Large cache to allow faster IST (Incremental sync) without needing a full SST if a node is down for a short period. |

---

## 3. Specialized Node Roles

### A. Core Master Nodes (node1, node2, node3)
- **Status:** Full Read/Write members.
- **Goal:** Provide High Availability. If any node dies, the others continue without data loss.

### B. Synchronous Read-Only Node (node-ro)
- **Status:** Participates in Galera synchronization but has `read_only=1`.
- **Goal:** Ensures 100% data consistency for analytical reads without the risk of accidental writes or asynchronous lag.

### C. Standalone Legacy Node (standalone-db)
- **Status:** Independent MariaDB instance (`wsrep_on` is absent).
- **Goal:** Simulates a legacy environment. The "MIGRATE" feature demonstrates moving data from an isolated silo into the synchronous cluster.

### D. Expansion Nodes (node4, node5)
- **Status:** Galera-ready but inactive (`wsrep_on=OFF`).
- **Goal:** Demonstrates **Hot-Joining**. When activated via the Dashboard, the configuration is modified to `ON`, triggering an automatic discovery and synchronization process.

---

## 4. Zero-Configuration Provisioning (SST)
One of the most powerful features of Galera is its ability to automatically provision new nodes.

### How it works:
- When a new node (`node4`) joins, it requests a state transfer.
- The cluster automatically selects a **Donor** node.
- The Donor performs an **SST (State Snapshot Transfer)** using `mariabackup`.
- **Result:** The new node automatically inherits all databases, tables, data, users, and permissions. No manual dump or schema injection is required.

---

## 5. Auto-Increment Strategy (Multi-Master)
In a Multi-Master cluster, preventing ID collisions is critical. Galera handles this automatically using an "Interleaved" strategy.

### How it works:
- **`innodb_autoinc_lock_mode=2`**: This is mandatory. It enables "interleaved" lock mode, which doesn't wait for a table-level lock, significantly improving performance for concurrent writes across multiple nodes.
- **Dynamic Offsets**: When `wsrep_auto_increment_control=ON` (default), Galera automatically adjusts the following variables based on the clúster size:
    - `auto_increment_increment`: Set to the number of nodes in the cluster.
    - `auto_increment_offset`: Set to a unique value for each node.
- **Result**: 
    - Node 1 will generate IDs: 1, 4, 7, 10...
    - Node 2 will generate IDs: 2, 5, 8, 11...
    - Node 3 will generate IDs: 3, 6, 9, 12...
- This ensures that two nodes writing at the exact same millisecond will **never** generate the same Primary Key.

---

## 6. Recovery Intelligence
All nodes use **Bind Mounts** for data. Our specialized `Repair` logic interacts directly with `grastate.dat` to clear the `safe_to_bootstrap` flag, automating what is usually a complex manual DBA task.
