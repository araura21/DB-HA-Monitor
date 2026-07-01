#!/usr/bin/env bash
# Aplica un perfil de red (RF-17) sobre la interfaz de red compartida por
# oracle-master/oracle-slave y sus sidecars network-tools-* (docker-compose.yml).
#
# Uso: ./apply_profile.sh <perfil> [interfaz]
#   perfil     nombre de archivo en network-profiles/ sin extensión (ej. wan-high-latency)
#   interfaz   interfaz de red dentro del contenedor (por defecto: eth0)
#
# Requiere: docker, jq

set -euo pipefail

PROFILE_NAME="${1:?Uso: apply_profile.sh <perfil> [interfaz]}"
IFACE="${2:-eth0}"
PROFILE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../network-profiles" && pwd)"
PROFILE_FILE="${PROFILE_DIR}/${PROFILE_NAME}.json"

if [[ ! -f "${PROFILE_FILE}" ]]; then
  echo "Perfil no encontrado: ${PROFILE_FILE}" >&2
  echo "Disponibles:" >&2
  ls "${PROFILE_DIR}"/*.json | xargs -n1 basename >&2
  exit 1
fi

DELAY_MS=$(jq -r '.delay_ms' "${PROFILE_FILE}")
JITTER_MS=$(jq -r '.jitter_ms' "${PROFILE_FILE}")
LOSS_PCT=$(jq -r '.loss_percent' "${PROFILE_FILE}")
RATE_KBIT=$(jq -r '.rate_kbit' "${PROFILE_FILE}")

apply_to_container() {
  local container="$1"
  echo "== ${container}: limpiando reglas netem previas en ${IFACE} =="
  docker exec "${container}" tc qdisc del dev "${IFACE}" root 2>/dev/null || true

  if [[ "${DELAY_MS}" == "0" && "${LOSS_PCT}" == "0" && "${RATE_KBIT}" == "null" ]]; then
    echo "== ${container}: perfil 'lan' -> sin degradación aplicada =="
    return
  fi

  local netem_args="delay ${DELAY_MS}ms"
  [[ "${JITTER_MS}" != "0" ]] && netem_args="${netem_args} ${JITTER_MS}ms distribution normal"
  [[ "${LOSS_PCT}" != "0" ]] && netem_args="${netem_args} loss ${LOSS_PCT}%"

  echo "== ${container}: tc qdisc add dev ${IFACE} root netem ${netem_args} =="
  docker exec "${container}" tc qdisc add dev "${IFACE}" root netem ${netem_args}

  if [[ "${RATE_KBIT}" != "null" ]]; then
    echo "== ${container}: limitando ancho de banda a ${RATE_KBIT}kbit =="
    docker exec "${container}" tc qdisc add dev "${IFACE}" parent 1: handle 10: tbf rate "${RATE_KBIT}kbit" burst 32kbit latency 400ms
  fi
}

echo ">>> Aplicando perfil de red '${PROFILE_NAME}' (${PROFILE_FILE})"
apply_to_container network-tools-master
apply_to_container network-tools-slave
echo ">>> Perfil '${PROFILE_NAME}' aplicado. Usar scripts/response-time/measure_response_time.py para medir."
