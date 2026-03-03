# MariaDB Galera Cluster: Knowledge Base & Architecture

## 1. Introduction
This document serves as the technical foundation for the Galera Cluster Proof of Concept (PoC). It explains the architecture, the resilience mechanisms, and why this synchronous model is superior to traditional asynchronous Master-Master setups.

---

## 2. Galera vs. Traditional Master-Master (The "Why")

If you have worked with traditional **Asynchronous Master-Master** replication, you have likely encountered the "Tedious Repair Loop": data drifts apart, auto-increment conflicts occur, and you end up writing manual scripts to checksum tables and decide which node has the "truth."

**Galera solves this fundamentally by changing the rules of replication:**

### A. Real Synchronous Replication
- **Traditional:** Node A writes, tells Node B about it later. If Node B fails before receiving the update, you have data loss and inconsistency.
- **Galera:** Node A performs a "Global Certification." Before a transaction is committed, all nodes must agree that there are no conflicts. If they agree, the data is written everywhere simultaneously. **Consistency is guaranteed by design.**

### B. Automatic Conflict Resolution (No more manual scripts)
In Galera, the model is designed to prevent normal replication drift and drastically reduce manual reconciliation work.
- If two nodes try to update the same row at the exact same millisecond, Galera detects the conflict *during* the certification phase.
- The first node to notify the cluster wins; the second node receives a `Deadlock error` and its transaction is rolled back.
- **Result:** Every node always has the exact same data.

### C. Automatic Node Provisioning (Self-Healing)
Repairing a broken node in a traditional setup is manual and error-prone. In Galera, it is an automated infrastructure event:
- **IST (Incremental State Transfer):** If a node leaves and returns quickly, it fetches only the missing transactions from the "Donor" node's cache.
- **SST (State Snapshot Transfer):** If a node's data is wiped or too old, it automatically requests a full clone. The Donor node sends a complete snapshot, and the joiner node initializes itself.
- **The Human factor:** You simply start the container; Galera does the rest.

---

## 3. The Three Pillars of Galera Resilience

### 1. The Quorum System (N/2 + 1)
Galera uses a majority-voting system to prevent **Split-Brain** (where two parts of a cluster start accepting different data during a network failure).
- In our 3-node cluster, if 1 node fails, the remaining 2/3 represent a majority. The cluster remains "Primary" and stays online.
- If 2 nodes fail, the remaining 1 node detects it no longer has a majority. It automatically transitions to **"Non-Primary"** mode and stops accepting writes to protect data integrity.

### 2. Global Transaction Certification
Every write is checked against the entire cluster's "Write Set" history. This ensures that even if you write to Node 1, Node 2, and Node 3 simultaneously, the sequential order of data remains identical across all members.

### 3. "Suicide" for Integrity
If a node detects that its internal data has somehow diverged from the cluster (e.g., a hardware bit-flip or manual manual table modification), the node will immediately **shut itself down**. 
- This is a feature, not a bug. It prevents the "corrupted" node from serving wrong data to your users. 
- You simply "Repair" (restart) the node, and it will perform an SST to fix itself using the healthy nodes as a reference.

---

## 4. Key Configuration Parameters

| Parameter | Function | Importance |
| :--- | :--- | :--- |
| `wsrep_on=ON` | Enables Galera replication. | Mandatory. |
| `binlog_format=ROW` | Replicates actual data changes, not SQL strings. | Prevents non-deterministic function errors. |
| `innodb_autoinc_lock_mode=2` | Optimized lock mode for interleaved auto-increments. | Prevents ID collisions in multi-master writes. |
| `wsrep_sst_method=mariabackup` | Method for full data cloning. | Non-blocking; cluster stays online during repair. |

## 5. Chaos Engineering & Advanced Recovery (The PoC)

This Proof of Concept (PoC) includes a control API and Dashboard to simulate failures and demonstrate Galera's resilience:

- **STOP (Graceful Shutdown):** Sends `SIGTERM`. The node leaves the cluster cleanly. Recovers via IST.
- **CRASH (Hardware Failure):** Sends `SIGKILL`. Simulates a power outage. The node drops out ungracefully. Recovers via crash recovery + IST/SST.
- **WIPE (Total Data Loss):** Deletes the physical `/data` folder on the host while the node is stopped. Simulates a dead hard drive. Recovers via full SST (cloning).

### ☢️ Global Disaster Recovery (Total Wipe)
If the entire cluster crashes simultaneously or loses quorum (e.g., all data is wiped), Galera enters a "safe mode" where no node will bootstrap a new cluster to prevent split-brain (`safe_to_bootstrap: 0`).

Our PoC includes a **Global Disaster Recovery** script (`disaster-recovery.sh`) that automates the complex manual recovery process:
1. Stops all surviving ghost containers.
2. Modifies `grastate.dat` on Node 1 to force `safe_to_bootstrap: 1`.
3. Demotes Node 2 and Node 3 to ensure they act as joiners.
4. Bootstraps Node 1 as the primary master.
5. Re-injects the base schema (`init.sql`) in case of total data wipe.
6. Starts Node 2 and 3, forcing them to perform an SST from Node 1.
7. Restarts the synchronous `node-ro` member as part of cluster recovery.

---

## 6. Summary for the PoC
This project demonstrates that **High Availability is no longer a manual task**. By leveraging Galera, we move from a world of "fixing databases" to a world of "managing infrastructure." If a node is inconsistent, we kill it, wipe it, and let the cluster heal it.
