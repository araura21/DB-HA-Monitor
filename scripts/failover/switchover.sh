#!/usr/bin/env bash
# Conmutación Master -> Slave ante caída no planificada del nodo Master (RF-07 a RF-09).
# Registra cada paso con marca temporal en milisegundos para trazabilidad (RS-07).

set -euo pipefail

LOG_FILE="${LOG_FILE:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/results/failover-events.log}"
mkdir -p "$(dirname "${LOG_FILE}")"

log_event() {
  local ts
  ts="$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
  echo "${ts} | $1" | tee -a "${LOG_FILE}"
}

log_event "SWITCHOVER_START detectada caída del nodo Master"

log_event "Deteniendo Extract/Pump en goldengate-master"
docker exec goldengate-master ggsci -s "stop extract eext" || log_event "WARN no se pudo detener eext (posible nodo ya caído)"
docker exec goldengate-master ggsci -s "stop extract epump" || log_event "WARN no se pudo detener epump"

log_event "Promoviendo oracle-slave a lectura-escritura"
docker exec oracle-slave sqlplus -s / as sysdba <<'SQL'
ALTER SESSION SET CONTAINER = FREEPDB1;
ALTER DATABASE OPEN READ WRITE;
EXIT;
SQL

log_event "Slave promovido. Reconfigurar GoldenGate en sentido Slave -> Master es un paso manual"
log_event "(ver goldengate/README.md sección 5) una vez que el nodo Master original sea restaurado."

log_event "SWITCHOVER_END"
