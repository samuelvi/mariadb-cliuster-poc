# Resumen de Conversación 1: Estrategia de Migración Zero Downtime

## Estado Inicial del Entorno
- **Cluster Galera:** 6 nodos funcionales y sincronizados (`node1` a `node5` + `node-ro`).
- **Nodo de Solo Lectura (`node-ro`):** Confirmado como nodo Galera con `read_only=1`.
- **Servidor Standalone (`standalone-db`):** Activo con `server-id=100` y `binlog_format=ROW`, pero sin `log_bin` habilitado.
- **Datos:** 50 registros de prueba inyectados en el cluster.

## Plan de Migración Propuesto (Zero Downtime)
1. **Fase 1 (Preparación):** 
   - Habilitar `log-bin=mysql-bin` en `standalone-db` (requiere reinicio).
   - Crear usuario de replicación en el origen.
2. **Fase 2 (Sincronización Inicial):** 
   - Ejecutar `mariadb-dump --single-transaction --master-data=2` para capturar el estado sin bloquear.
   - Importar el dump en `node1`. Galera sincronizará el resto automáticamente.
3. **Fase 3 (Puente de Replicación):** 
   - Configurar `CHANGE MASTER TO` en `node1` usando la posición del binlog del dump.
   - Iniciar replicación asíncrona (`START SLAVE`).
4. **Fase 4 (Cutover Final):** 
   - Poner Standalone en `read_only=1`.
   - Esperar a que `Seconds_Behind_Master` sea 0 en el cluster.
   - Redirigir el tráfico del API/App al cluster.
   - Detener replicación y limpiar configuración.

## Configuraciones Detectadas
- Origen: `server-id=100`, `binlog_format=ROW`.
- Destino (node1): `server-id=1`, `log_bin=mysql-bin`, `wsrep_on=ON`.
