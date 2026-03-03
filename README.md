# MariaDB Galera Cluster 🚀

HA Cluster (3 Synchronous R/W Nodes) + 1 RO Node (Synchronous) + Node.js API (Failover) + **Interactive React Dashboard**.

## ⚡ Quick Start

```bash
make up            # 1. Start full stack (Wait ~1 min for DB sync)
make seed          # 2. Inject initial test data
make dashboard     # 3. Open the UI in your browser
```

## 🖥️ Interactive Dashboard (Port 5173)

Access the UI at: **[http://localhost:5173](http://localhost:5173)**

The dashboard allows you to:
- **Monitor Quorum**: View the real-time cluster size and health status.
- **Node Status**: See if containers are `online`, `offline`, or in an `error` state.
- **Live Data**: Check the exact row count on each individual node to verify replication.
- **Chaos Controls**: 
    - **Stop**: Graceful shutdown (SIGTERM).
    - **Crash**: Simulated hardware failure/crash (SIGKILL).
    - **Wipe**: Total data loss simulation (deletes `/data` folder on the host).
    - **Start**: Node recovery and automatic data resynchronization (IST/SST).
- **Traffic Injection**: Trigger new data inserts targeted at specific nodes.
- **Global Disaster Recovery**: A single button to rescue the cluster from a total split-brain or multi-node data wipe, re-bootstrapping the primary node and forcing others to clone the fresh state.
- **Expansion Join (One-Shot)**: `node4` and `node5` can be joined once; after joining, the action is no longer available.

## 🛠️ Management Commands (Makefile)

- `make up`: Start everything (DBs, API, and Dashboard).
- `make status`: Validate quorum and synchronization status via CLI.
- `make test`: Run full laboratory verification suite.
- `make seed`: Inject 50 random test records.
- `make clean`: Full reset (deletes all containers and local data).

## 🌐 API Endpoints (Localhost:3000)

| Endpoint | Action | Target Node |
| :--- | :--- | :--- |
| [http://localhost:3000/health](http://localhost:3000/health) | API Health Check | Node-RO |
| [http://localhost:3000/api/cluster/status](http://localhost:3000/api/cluster/status) | Real Galera Status | Dynamic |
| [http://localhost:3000/api/nodes/stats](http://localhost:3000/api/nodes/stats) | Detailed Per-Node Stats | Individual Nodes |
| [http://localhost:3000/api/users](http://localhost:3000/api/users) | List Users | Node-RO |
| `POST /api/cluster/recover` | Initiate Disaster Recovery | Global |

## 📁 Structure
- `/docker`: MariaDB infrastructure and config.
- `/scripts`: Operational scripts reusable in production-style environments.
- `/src`: Node.js API and Dashboard source code.
- `/tests`: Automated failure simulation suite.
- `Makefile`: Full automation entry point.

## 📄 Documentation & Knowledge Base

- [🧭 Project Context & Roadmap](PROJECT_CONTEXT.md) - Baseline funcional, estado real del repo, inconsistencias y plan de mejora.
- [🗂️ Docs Index](docs/README.md) - Mapa de documentación activa y archivada.
- [📘 Galera Architecture Design](docs/01-GALERA-ARCHITECTURE.md) - Deep dive into resilience and sync logic.
- [⚙️ Node Configuration Reference](docs/02-NODE-CONFIGURATION-REFERENCE.md) - Professional parameter breakdown.
- [🧰 Scripts Catalog](docs/03-SCRIPTS-CATALOG.md) - Inventario operativo de scripts, usos y contratos.
- [🧠 Project Skills](SKILLS.md) - Skills recomendadas para trabajar en este repositorio.
