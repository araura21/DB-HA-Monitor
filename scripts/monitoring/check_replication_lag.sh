#!/usr/bin/env bash
# Healthcheck de GoldenGate (RF-06): consulta el estado de Extract/Pump/Replicat
# y expone un JSON de una sola línea para que el backend del dashboard lo pueda
# leer (por ejemplo, ejecutando este script vía `docker exec` o cron + archivo).

set -euo pipefail

TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"

extract_info() {
  docker exec goldengate-master ggsci -s "info extract eext, detail" 2>/dev/null || echo "UNAVAILABLE"
}

pump_info() {
  docker exec goldengate-master ggsci -s "info extract epump, detail" 2>/dev/null || echo "UNAVAILABLE"
}

replicat_info() {
  docker exec goldengate-slave ggsci -s "info replicat erep, detail" 2>/dev/null || echo "UNAVAILABLE"
}

EXTRACT_STATUS="$(extract_info)"
PUMP_STATUS="$(pump_info)"
REPLICAT_STATUS="$(replicat_info)"

cat <<JSON
{
  "timestamp": "${TIMESTAMP}",
  "extract": $(printf '%s' "${EXTRACT_STATUS}" | jq -Rs .),
  "pump": $(printf '%s' "${PUMP_STATUS}" | jq -Rs .),
  "replicat": $(printf '%s' "${REPLICAT_STATUS}" | jq -Rs .)
}
JSON
