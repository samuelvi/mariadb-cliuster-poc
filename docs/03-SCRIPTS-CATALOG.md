# Scripts Catalog

Este catálogo centraliza los scripts operativos del laboratorio MariaDbCluster, su propósito, parámetros y comportamiento.

## 1. Scripts de orquestación y diagnóstico

### `docker/init-scripts/validate-cluster.sh`
- Propósito: validar el estado de sincronización de todos los nodos conocidos.
- Uso:
```bash
docker exec -it node1 bash /scripts/validate-cluster.sh
```
- Salida esperada: estado por nodo (`Synced`, `OFF (Standalone)`, `Unreachable/Down`).

### `docker/init-scripts/health-check.sh`
- Propósito: healthcheck específico por nodo.
- Uso:
```bash
bash /app/docker/init-scripts/health-check.sh node1
```
- Criterio:
  - Para nodos Galera: `wsrep_local_state_comment` en `Synced` o `Donor/Desynced`.
  - Para `node-ro`: responde `SELECT 1`.

### `docker/init-scripts/disaster-recovery.sh`
- Propósito: recuperación global tras desastre/split severo.
- Uso:
```bash
bash /app/docker/init-scripts/disaster-recovery.sh
```
- Efecto: fuerza bootstrap en `node1`, levanta `node2`,`node3`,`node-ro` y restaura base mínima si detecta esquema vacío.

## 2. Scripts reutilizables de gestión de nodos

Ruta base: `docker/node-actions/`

### `common.sh`
- Propósito: utilidades compartidas (validación de nodos y resolución de rutas de config/data).
- Entradas: `<nodeId>`.
- Nodos soportados: `node1`,`node2`,`node3`,`node4`,`node5`,`node-ro`,`standalone-db`.

### `start-node.sh`
- Propósito: iniciar un nodo de forma controlada.
- Uso:
```bash
sh /app/docker/node-actions/start-node.sh node2
```
- Notas:
  - Ajusta `safe_to_bootstrap` según contexto para reducir riesgo de bootstrap incorrecto.

### `stop-node.sh`
- Propósito: parada ordenada de nodo.
- Uso:
```bash
sh /app/docker/node-actions/stop-node.sh node2
```

### `crash-node.sh`
- Propósito: simular crash abrupto (`SIGKILL`).
- Uso:
```bash
sh /app/docker/node-actions/crash-node.sh node2
```

### `wipe-node.sh`
- Propósito: simular pérdida total de datos del nodo.
- Uso:
```bash
sh /app/docker/node-actions/wipe-node.sh node2
```
- Efecto: mata el contenedor (si está activo) y elimina contenido de `docker/mariadb/<node>/data`.

### `join-node.sh`
- Propósito: unir nodos de expansión al clúster.
- Uso:
```bash
sh /app/docker/node-actions/join-node.sh node4
```
- Restricciones:
  - Solo permite `node4` y `node5`.
  - Acción one-shot: si `wsrep_on` ya está en `ON`, devuelve error y no repite la acción.

## 3. Scripts de test

### `tests/lab-verification.js`
- Propósito: matriz integral de verificación del laboratorio.
- Cobertura:
  - Replicación inicial 3 R/W + 1 RO.
  - Join de `node4` y `node5`.
  - Replicación completa 5 R/W + 1 RO.
  - Escenarios `stop/start`, `crash/start`, `wipe/start` por cada nodo R/W unido.
  - Migración de `standalone-db` a cluster.
- Uso:
```bash
node tests/lab-verification.js
```

### `tests/integration-suite.js`
- Propósito: verificación rápida de integración (subset).
- Uso:
```bash
node tests/integration-suite.js
```

### `tests/run-all.js`
- Propósito: compatibilidad legacy para lanzar la suite completa.
- Uso:
```bash
node tests/run-all.js
```

## 4. API que invoca scripts
- Endpoint: `POST /api/nodes/:nodeId/:action`
- Acciones soportadas: `start`, `stop`, `crash`, `wipe`, `join`
- Política `join`:
  - sólo `node4/node5`
  - one-shot (si ya unido devuelve conflicto)

## 5. Mantenimiento recomendado
- Toda nueva operación crítica de nodo debe añadirse primero como script en `docker/node-actions/`.
- La API debe permanecer como capa de orquestación delgada (validación + invocación de script).
- Este catálogo debe actualizarse en el mismo cambio que añada/modifique scripts.
