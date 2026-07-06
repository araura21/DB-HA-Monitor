# DV-HA-MONITOR — Resumen de Implementación

## Estrategias de replicación y alta disponibilidad de bases de datos relacionales mediante contenedores

**Proyecto:** Universidad de las Fuerzas Armadas – ESPE | Lectura y escritura de textos académicos (NRC 31139)
**Integrantes:** David Pilaguano, Andrea Raura, Erick Tufiño
**Documento base:** `requirements.md`
**Este documento:** resume la implementación técnica realizada del prototipo, para uso directo en el informe final.

---

## 1. Objetivo del prototipo

Construir y demostrar un **prototipo funcional** de arquitectura de base de datos relacional distribuida y de alta disponibilidad, definido íntegramente como código (`docker-compose.yml`), compuesto por:

- Una base de datos **Oracle en esquema Master-Slave**.
- **Replicación mediante Oracle GoldenGate** entre ambos nodos.
- Un **esquema de datos complejo** (9 tablas relacionadas) idéntico en Master y Slave.
- Un módulo de **simulación de distintas condiciones de red** entre los nodos (en lugar de pruebas de volumen, que quedan para una fase posterior).
- Un **script de medición de tiempos de respuesta** que cuantifica el impacto de cada condición de red sobre la replicación.
- Un **dashboard web** de monitoreo con autenticación, que visualiza el estado del clúster, el lag de replicación, los incidentes y los perfiles de red simulados.

---

## 2. Arquitectura general

```
                    ┌───────────────────────────┐
                    │   Docker Compose (IaC)    │
                    └───────────────────────────┘
                               │
     ┌────────────────┬───────┴────────┬─────────────────┐
     │  red: ha-replication-net (aislada)                │  red: ha-dashboard-net
     │                                                    │
 ┌───▼──────┐     ┌────▼─────┐    ┌─────▼──────┐   ┌──────▼───────┐   ┌─────────────────┐
 │oracle-   │     │oracle-   │    │goldengate- │   │goldengate-   │   │dashboard-backend│──▶ dashboard-frontend
 │master    │◀───▶│slave     │    │master      │──▶│slave         │   │ (Node/Express)  │    (React/Vite)
 │(esquema  │     │(esquema  │    │Extract+Pump│    │Replicat      │   └─────────────────┘
 │complejo) │     │complejo) │    └────────────┘    └──────────────┘
 └────┬─────┘     └────┬─────┘
      │                │
 ┌────▼──────┐    ┌─────▼─────┐
 │network-   │    │network-   │   (comparten el network namespace del nodo Oracle
 │tools-     │    │tools-     │    correspondiente vía network_mode: service:*,
 │master     │    │slave      │    aplican tc/netem para simular perfiles de red)
 └───────────┘    └───────────┘
```

**Nodos Oracle:** imagen `gvenzl/oracle-free:23-slim` (gratuita, sin necesidad de login), usada para hacer el prototipo accesible sin licencia Enterprise. Se documenta que en un entorno productivo certificado se usaría la imagen Enterprise/Standard de `container-registry.oracle.com`.

**GoldenGate:** imagen oficial `container-registry.oracle.com/goldengate/goldengate:21.3.0.0.0` (requiere `docker login` y aceptar licencia Oracle).

**Redes Docker:**
- `ha-replication-net`: tráfico de replicación aislado (Master, Slave, GoldenGate, sidecars de red).
- `ha-dashboard-net`: expone el dashboard sin mezclar tráfico de replicación con tráfico público.

---

## 3. Esquema de datos complejo

Definido en `oracle/master/init/01_schema.sql` (idéntico en `oracle/slave/init/01_schema.sql`), dominio de ventas/inventario, **9 tablas** con relaciones 1:N, claves foráneas, índices y restricciones:

| Tabla | Relación |
|---|---|
| `departments` | — |
| `employees` | FK → `departments` |
| `categories` | — |
| `products` | FK → `categories` |
| `warehouses` | — |
| `inventory_stock` | FK → `products`, `warehouses` (PK compuesta) |
| `customers` | — |
| `orders` | FK → `customers`, `employees` |
| `order_items` | FK → `orders`, `products` |

Además:
- `response_time_results`: tabla donde el script de medición guarda cada resultado (perfil de red, operación, tiempo en Master, tiempo de visibilidad en Slave).
- Todas las tablas tienen `SUPPLEMENTAL LOG DATA (ALL) COLUMNS`, requisito de Oracle GoldenGate para poder capturar los cambios completos de cada fila.
- `oracle/master/init/02_seed.sql` carga datos de ejemplo (departamentos, empleados, productos, pedidos) solo en el Master; deben propagarse al Slave vía GoldenGate.
- `oracle/{master,slave}/init/00_ggate_user.sql` crea el usuario `ggadmin` y habilita `ENABLE_GOLDENGATE_REPLICATION`.

---

## 4. Replicación con Oracle GoldenGate

Componentes (parámetros en `goldengate/master/dirprm/` y `goldengate/slave/dirprm/`):

- **Extract (`eext`)**: en `goldengate-master`, captura los cambios del esquema `app_schema` desde el redo log del Master.
- **Data Pump (`epump`)**: en `goldengate-master`, envía el trail capturado hacia `goldengate-slave` a través de la red de replicación.
- **Replicat (`erep`)**: en `goldengate-slave`, aplica los cambios recibidos sobre el esquema del Slave.

El registro de estos procesos en GGSCI (credential store, `ADD EXTRACT`, `ADD REPLICAT`, etc.) no es automatizable por SQL puro; está documentado paso a paso en `goldengate/README.md`, incluyendo los comandos de verificación de estado/lag (`INFO EXTRACT`, `INFO REPLICAT`) que alimentan el monitoreo (RF-06).

**Modo de sincronía:** replicación lógica asíncrona (a diferencia del diseño original en PostgreSQL con streaming replication síncrona), consistente con cómo opera GoldenGate.

---

## 5. Simulación de distintas condiciones de red

En lugar de evaluar volumen en esta fase, el prototipo simula 4 escenarios de red entre Master y Slave (`network-profiles/*.json`):

| Perfil | Delay | Jitter | Pérdida | Ancho de banda | Escenario representado |
|---|---|---|---|---|---|
| `lan` | 0 ms | 0 ms | 0% | sin límite | Red local ideal (línea base) |
| `wan-high-latency` | 150 ms | 20 ms | 0% | sin límite | Enlace entre sedes lejanas |
| `limited-bandwidth` | 40 ms | 5 ms | 0% | 512 kbit/s | Sucursal remota con poco ancho de banda |
| `packet-loss` | 60 ms | 15 ms | 5% | sin límite | Red inalámbrica inestable |

**Mecanismo técnico:** los contenedores `network-tools-master` y `network-tools-slave` (imagen `nicolaka/netshoot`) se levantan con `network_mode: "service:oracle-master"` / `"service:oracle-slave"`, es decir, **comparten el namespace de red** del nodo Oracle correspondiente. Esto permite aplicar reglas `tc qdisc ... netem` (delay, jitter, pérdida, límite de tasa con `tbf`) directamente sobre la interfaz real del nodo, sin afectar al resto del host.

El script [`scripts/network-sim/apply_profile.sh`](scripts/network-sim/apply_profile.sh) lee el JSON del perfil y aplica/limpia las reglas `tc` vía `docker exec` en ambos sidecars.

---

## 6. Script de medición de tiempos de respuesta

[`scripts/response-time/measure_response_time.py`](scripts/response-time/measure_response_time.py) (Python + `oracledb`, modo thin, sin requerir Oracle Instant Client):

Por cada iteración:
1. Inserta un pedido (`orders` + `order_items`) en el Master y mide el tiempo de commit (`master_ms`).
2. Hace *polling* sobre el Slave hasta que el pedido es visible (o hasta 15 s de timeout), midiendo el tiempo de propagación de GoldenGate (`slave_visibility_ms`).
3. Guarda cada medición en `results/<perfil>.csv` **y** en la tabla `response_time_results` del Master.

Uso:
```
python measure_response_time.py --profile wan-high-latency --iterations 20
```

Esto permite comparar cuantitativamente el impacto de cada perfil de red sobre el tiempo de propagación de la replicación — el objetivo experimental central de esta fase.

---

## 7. Monitoreo y failover

- [`scripts/monitoring/check_replication_lag.sh`](scripts/monitoring/check_replication_lag.sh): consulta `INFO EXTRACT`/`INFO REPLICAT` vía GGSCI y expone el resultado como JSON, listo para ser consumido por el dashboard.
- [`scripts/failover/switchover.sh`](scripts/failover/switchover.sh): ante la caída del Master, detiene `eext`/`epump`, promueve el Slave a lectura-escritura (`ALTER DATABASE OPEN READ WRITE`) y registra cada paso con marca de tiempo en `results/failover-events.log` (trazabilidad/auditoría).

---

## 8. Dashboard de administración

**Backend** (`dashboard/backend`, Node.js + Express):
- Autenticación con JWT (`/api/auth/login`) y control de acceso por rol (`requireOperator` para operaciones críticas: forzar failover, cambiar perfil de red).
- `MOCK_MODE=true|false`: en `true` sirve datos simulados (`src/mock/data.js`) para poder demostrar el dashboard sin depender de que Oracle/GoldenGate estén levantados; en `false` consulta datos reales vía `src/services/oracleClient.js` (node-oracledb, modo thin).
- Endpoints: `/api/metrics/instances`, `/api/metrics/replication`, `/api/metrics/response-time`, `/api/metrics/network-profiles` (+ activar perfil), `/api/metrics/incidents`, `/api/metrics/failover`.

**Frontend** (`dashboard/frontend`, React + Vite + Recharts), 4 pestañas:

1. **Global Status**: gráfico en tiempo real de tiempos de respuesta (Master vs. visibilidad en Slave) con selector de escala temporal (5m/1h/16h), y tabla de instancias del clúster (Instance ID, Type, IP, Replication Lag, Status) con buscador.
2. **Replication Monitor**: detalle de los 3 procesos GoldenGate (Extract, Data Pump, Replicat) — nodo, lag individual y estado — más el modo de sincronía activo.
3. **Logs**: consola histórica de incidentes (info/warning/critical) con marca de tiempo, y botón para forzar un failover de demostración.
4. **Network Simulation**: los 4 perfiles de red con sus parámetros técnicos y un control para activarlos, lo que retroalimenta el lag mostrado en las otras pestañas.

Al detectar un nodo caído se dispara un **banner de alerta intermitente** ("Failover validation test log: ..."), y toda operación crítica requiere sesión iniciada.

---

## 9. Seguridad aplicada en el prototipo

- Tráfico de replicación aislado en la red Docker `ha-replication-net` (sin exposición pública directa).
- Credenciales (Oracle, GoldenGate, dashboard) gestionadas por variables de entorno (`.env`, no versionado — ver `.gitignore`), nunca hardcodeadas en `docker-compose.yml`.
- Autenticación obligatoria para el dashboard (JWT) y RBAC simple para diferenciar lectura de operaciones críticas.
- Registro con marca de tiempo de eventos de failover y cambios de perfil de red, para trazabilidad/auditoría.

---

## 10. Estructura final del repositorio

```
DB-HA-Monitor/
├── docker-compose.yml
├── .env.example
├── requirements.md
├── DV-HA-MONITOR.md
├── oracle/
│   ├── master/init/  (00_ggate_user.sql, 01_schema.sql, 02_seed.sql)
│   └── slave/init/   (00_ggate_user.sql, 01_schema.sql)
├── goldengate/
│   ├── master/dirprm/ (eext.prm, epump.prm)
│   ├── slave/dirprm/  (erep.prm)
│   └── README.md      (pasos GGSCI)
├── network-profiles/  (lan, wan-high-latency, limited-bandwidth, packet-loss .json)
├── scripts/
│   ├── network-sim/apply_profile.sh
│   ├── monitoring/check_replication_lag.sh
│   ├── failover/switchover.sh
│   └── response-time/ (measure_response_time.py, requirements.txt)
└── dashboard/
    ├── backend/  (Node/Express, mock + modo real)
    └── frontend/ (React/Vite, 4 vistas)
```

---

## 11. Estado de validación

- `docker compose config` valida sin errores de sintaxis.
- Backend y frontend probados localmente en modo mock: login, endpoints de métricas y las 4 vistas funcionando correctamente en el navegador.
- Oracle Master/Slave y GoldenGate: definidos y documentados completamente (compose, esquema, parámetros, README de configuración manual vía GGSCI), pendientes de ejecución con recursos/licencia Oracle del equipo (`docker login container-registry.oracle.com` + pasos de `goldengate/README.md`).
- Pruebas de **volumen/carga masiva** quedan explícitamente fuera de alcance de este prototipo (documentado como trabajo futuro).

---

*Documento generado a partir de la implementación realizada sobre `requirements.md`, para uso en la redacción del informe final del proyecto.*
