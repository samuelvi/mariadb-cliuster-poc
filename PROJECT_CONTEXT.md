# MariaDbCluster - Contexto Global del Proyecto

## 1. Qué es este proyecto
MariaDbCluster es un laboratorio para validar resiliencia en un clúster MariaDB Galera con Docker Compose, una API Node.js y un dashboard Vite/React orientado a operación y pruebas de caos.

Objetivo principal: demostrar replicación, expansión de nodos, recuperación ante fallos (`stop`, `crash`, `wipe`) y migración de datos desde una base standalone hacia el clúster.

## 2. Topología funcional
- Nodos R/W base: `node1`, `node2`, `node3`.
- Nodo sólo lectura en cluster: `node-ro`.
- Base independiente fuera de cluster: `standalone-db`.
- Nodos de expansión: `node4`, `node5`.
  - Arrancan inicialmente con `wsrep_on=OFF`.
  - Se unen bajo acción explícita `join`.
  - `join` es one-shot: una vez unidos, no se permite repetir.

## 3. Arquitectura en el repositorio
- Orquestación: `docker/docker-compose.yml`
- API: `src/app.js`
- Config DB pools: `src/config/database.js`
- Dashboard único activo: `src/dashboard/`
- Scripts de operación:
  - `scripts/cluster/`
  - `scripts/node-actions/`
- Tests de laboratorio: `tests/lab-verification.js` (wrapper: `tests/run-all.js`)

## 4. Cambios implementados (actualización 2026-03-03)

### 4.1 Contrato de acciones de nodo alineado
- API pública en `POST /api/nodes/:nodeId/:action`:
  - `start`, `stop`, `crash`, `wipe`, `join`
- Se elimina el contrato público `kill` y se normaliza a `crash`.

### 4.2 Operaciones críticas extraídas a scripts reutilizables
Se añadió `scripts/node-actions/`:
- `common.sh`
- `start-node.sh`
- `stop-node.sh`
- `crash-node.sh`
- `wipe-node.sh`
- `join-node.sh`

La API ahora actúa como capa delgada de validación + ejecución de scripts.

### 4.3 Join one-shot para nodos de expansión
- `join-node.sh` sólo permite `node4` y `node5`.
- Si el nodo ya tiene `wsrep_on=ON`, devuelve error y la API responde conflicto (`409`).
- Dashboard usa `can_join` desde `/api/nodes/stats`; el botón desaparece tras la unión.
- `can_join` prioriza estado runtime (`wsrep_on`) cuando el nodo está online para evitar falsos positivos por desalineación temporal de `my.cnf`.

### 4.4 Dashboard de documentación dinámico
- Nuevo endpoint `GET /api/docs`: lista todos los `.md` públicos (`README.md` + `docs/**/*.md`).
- `GET /api/docs/:filename(*)`: carga contenido por ruta relativa permitida.
- Dashboard muestra selector dinámico de documentos.
- Render Markdown mejorado (encabezados, listas, tablas, bloques de código, citas, enlaces).

### 4.5 Test matrix integral del laboratorio
- Nueva suite `tests/lab-verification.js` con cobertura de:
  - Replicación inicial 3 R/W + 1 RO.
  - Join de `node4` y `node5` con validación one-shot.
  - Replicación sobre 5 R/W + 1 RO.
  - Escenarios por nodo R/W unido:
    - `stop` + ingesta + `start` + verificación de convergencia.
    - `crash` + ingesta + `start` + verificación de convergencia.
    - `wipe` + ingesta + `start` + verificación de convergencia.
  - Migración `standalone-db -> cluster` y verificación final de replicación.

### 4.6 Higiene de repositorio
- Eliminado frontend duplicado `dashboard/`.
- Se mantiene una única fuente de dashboard en `src/dashboard/`.

### 4.7 Documentación operativa
- Nuevo catálogo: `docs/03-SCRIPTS-CATALOG.md`.
- Nuevo índice documental: `docs/README.md`.
- Conversaciones históricas movidas a `docs/archive/`.
- `README.md` actualizado con enlaces al contexto y catálogo.
- Nuevo índice de skills: `SKILLS.md`.
- Nueva skill local de mantenimiento de contexto: `.skills/project-context-maintainer/SKILL.md`.
- Estructura de skills local centralizada en `.skills/` con `.codex` como symlink compatible.

### 4.8 Refactor de scripts a raíz del proyecto
- Scripts reutilizables para producción movidos a `scripts/` en la raíz.
- Acciones de nodos ubicadas en `scripts/node-actions/`.
- Scripts de cluster ubicados en `scripts/cluster/`.
- Rutas refactorizadas en API, `docker-compose`, `Makefile` y documentación.

## 5. Inventario de scripts (resumen)

### `docker/init-scripts`
- `init.sql`: esquema y datos base para bootstrap de base.

### `scripts/cluster`
- `validate-cluster.sh`: estado Galera por nodo.
- `health-check.sh`: health por nodo.
- `disaster-recovery.sh`: recuperación global.

### `scripts/node-actions`
- `start-node.sh`, `stop-node.sh`, `crash-node.sh`, `wipe-node.sh`, `join-node.sh`.

### `tests`
- `lab-verification.js`: suite integral E2E del laboratorio.
- `integration-suite.js`: suite reducida de integración.
- `run-all.js`: wrapper a la suite principal.

## 6. Criterios de operación vigentes
- Gestión de nodos vía API + scripts reutilizables.
- Expansión de cluster controlada y no repetible para `node4/node5`.
- Documentación markdown consultable desde el dashboard.
- Suite de pruebas diseñada para validar resiliencia y migración de punta a punta.
- Toda petición que cambie el sistema debe cerrar con actualización de `PROJECT_CONTEXT.md`.
- Si una tarea toca frontend (`src/dashboard`), se debe ejecutar build fresco (`npm run build`) y refrescar/reiniciar runtime si procede para validar visibilidad de cambios.

## 7. Verificación ejecutada
Comandos ejecutados para validación end-to-end en este entorno:
```bash
make up
npm test
```
Resultado:
- `npm test` finalizó correctamente.
- La suite `tests/lab-verification.js` completó todos los escenarios y terminó con:
  - `=== ALL LAB SCENARIOS PASSED ===`

Notas de entorno:
- La ejecución de Docker/API y de la suite E2E requirió permisos elevados en esta sesión.
