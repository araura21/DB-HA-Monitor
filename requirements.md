# Requerimientos y Guía de Implementación
## Estrategias de replicación y alta disponibilidad de bases de datos relacionales mediante contenedores

**Proyecto:** Universidad de las Fuerzas Armadas – ESPE | Lectura y escritura de textos académicos (NRC 31139)
**Integrantes:** David Pilaguano, Andrea Raura, Erick Tufiño
**Fuente del análisis:** Plan de investigación (01/jun/2026) + Avance del Trabajo de Investigación (21/jun/2026) + ajuste de alcance técnico (01/jul/2026)

---

## 1. Contexto y objetivo de la aplicación

El proyecto exige construir un **prototipo funcional** de arquitectura de base de datos relacional distribuida, contenerizada y de alta disponibilidad (HA), definido íntegramente mediante un **`docker-compose.yml`**. La arquitectura consta de una **base de datos principal Oracle en esquema Master-Slave**, con **replicación mediante Oracle GoldenGate** entre ambos nodos. Tanto el nodo maestro como el nodo réplica deben alojar un **esquema de datos complejo** (múltiples tablas relacionadas, claves foráneas, índices y restricciones), de forma que la replicación se valide sobre una estructura realista y no sobre una tabla trivial.

En esta etapa **no se evalúa volumen ni carga masiva de datos** (esa prueba se realizará en una fase posterior). En su lugar, el foco experimental del prototipo es **simular distintas condiciones de red** (latencia, ancho de banda limitado, pérdida de paquetes, jitter) entre el nodo maestro y el nodo réplica, y usar un **script de medición** que capture los **tiempos de respuesta** de las operaciones de lectura/escritura y del proceso de replicación bajo cada escenario de red simulado.

El entregable de esta fase es el **prototipo**: el `docker-compose` funcionando, el esquema complejo replicado por GoldenGate, los escenarios de red simulados y el script de tiempos de respuesta con sus resultados iniciales.

---

## 2. Requerimientos Funcionales (RF)

### Módulo de infraestructura / clúster de base de datos
| ID | Requerimiento |
|----|----------------|
| RF-01 | El sistema debe desplegar, mediante un único `docker-compose.yml` (IaC), un clúster con una **base de datos Oracle principal (Master)** y una **base de datos Oracle réplica (Slave)**. |
| RF-02 | El sistema debe implementar **replicación mediante Oracle GoldenGate** (procesos Extract/Pump en el nodo maestro y Replicat en el nodo réplica) para propagar los cambios del esquema desde el Master hacia el Slave. |
| RF-03 | Ambos nodos (Master y Slave) deben contener el **mismo esquema relacional complejo**: mínimo 6-8 tablas con relaciones (1:N y N:M), claves primarias/foráneas, índices y restricciones de integridad, de modo que la replicación se pruebe sobre transacciones con dependencias reales (no un caso trivial de una sola tabla). |
| RF-04 | El sistema debe mapear **volúmenes persistentes** del host hacia los directorios de datos de Oracle (`/opt/oracle/oradata` o equivalente) en cada nodo, para desacoplar el ciclo de vida de los contenedores del estado transaccional. *(El volumen de datos —cantidad de registros/carga— se probará en una fase posterior; en este prototipo el requerimiento cubre solo la persistencia, no el volumen de prueba.)* |
| RF-05 | El tráfico de replicación de GoldenGate debe circular dentro de **redes virtuales Docker (Docker Network)** definidas en el propio `docker-compose`, permitiendo aplicar sobre ellas condiciones de red simuladas (ver módulo experimental). |

### Módulo de monitoreo y failover
| ID | Requerimiento |
|----|----------------|
| RF-06 | El sistema debe ejecutar un **demonio de monitoreo continuo** que consulte periódicamente el estado del nodo Master y el **lag de replicación de GoldenGate** (mediante `GGSCI` / vistas de checkpoint, ej. `INFO REPLICAT`, `INFO EXTRACT`). |
| RF-07 | Ante una caída no planificada del nodo Master, el sistema debe ejecutar un **script de conmutación (switchover)** que detenga los procesos de Extract/Replicat en la dirección Master→Slave, promueva el nodo Slave a lectura-escritura y reconfigure GoldenGate en sentido inverso. |
| RF-08 | El sistema debe registrar cada cambio de topología (conmutación, reinicio de procesos GoldenGate) sin requerir intervención manual sobre el `docker-compose` en ejecución. |
| RF-09 | El sistema debe registrar cada evento de monitoreo/conmutación con **marca temporal en milisegundos**, para trazabilidad y auditoría. |

### Módulo HCI / Dashboard de administración
| ID | Requerimiento |
|----|----------------|
| RF-10 | **Vista 1 – Panel Global de Estado:** indicadores visuales verde/rojo por nodo (Master/Slave) y gráfico de **tiempos de respuesta** en el tiempo, con selector de escala temporal (1h, 5m, 16h, etc.). |
| RF-11 | **Vista 2 – Módulo de Configuración de Replicación:** tabla dinámica con el **lag de GoldenGate** (segundos/registros pendientes) por proceso (Extract/Pump/Replicat) y control para alternar entre los escenarios de red simulados. |
| RF-12 | **Vista 3 – Consola Histórica de Incidentes:** listado cronológico de alertas y log interactivo de eventos de conmutación y degradación de red simulada, con marcas temporales. |
| RF-13 | El dashboard debe mostrar una **tabla de instancias** con columnas: Instance ID, Type (Master/Slave), IP Address, GoldenGate Lag, Status (ACTIVE/SYNCED), con buscador (search). |
| RF-14 | Ante un evento de conmutación o degradación de red simulada, la interfaz debe **cambiar dinámicamente de estado** y emitir una **alerta visual e intermitente de alta prioridad** (banner/notificación tipo "Response time test: X.XX ms – Network profile: WAN-high-latency"). |
| RF-15 | El dashboard debe incluir navegación por pestañas: Replication Monitor, Instance View, Logs, Network Simulation. |
| RF-16 | Debe existir gestión de sesión/usuario visible en la interfaz (ícono de perfil, notificaciones, configuración de cuenta). |

### Módulo de simulación de red y medición de tiempos de respuesta
| ID | Requerimiento |
|----|----------------|
| RF-17 | El sistema debe permitir **simular distintos perfiles de red** entre el nodo Master y el nodo Slave (ej. LAN ideal, WAN con latencia alta, ancho de banda limitado, pérdida de paquetes/jitter), aplicados sobre la red Docker definida en RF-05. |
| RF-18 | El sistema debe contar con un **script** (Python/Bash) que, para cada perfil de red simulado, ejecute un conjunto de operaciones de lectura/escritura sobre el esquema complejo y **mida el tiempo de respuesta** de: (a) la transacción en el Master, (b) la propagación vía GoldenGate hasta que el dato es visible en el Slave. |
| RF-19 | El sistema debe **registrar los tiempos de respuesta** de cada perfil de red en un archivo/tabla de resultados (CSV o tabla Oracle), para su análisis estadístico posterior (promedio, desviación, máximo/mínimo por escenario). |
| RF-20 | Las pruebas de **volumen** (grandes cantidades de registros/transacciones concurrentes) quedan explícitamente **fuera de alcance de este prototipo** y se documentan como trabajo futuro de una fase posterior de pruebas de carga. |

---

## 3. Requerimientos No Funcionales (RNF)

| ID | Categoría | Requerimiento |
|----|-----------|----------------|
| RNF-01 | Disponibilidad | El sistema debe permitir una conmutación (switchover) Master→Slave documentada y repetible, aunque en esta fase de prototipo no se exige un umbral estricto de RTO (se prioriza medir tiempos de respuesta de red). |
| RNF-02 | Confiabilidad | La replicación GoldenGate debe garantizar que no existan transacciones perdidas entre el checkpoint del Extract y el Replicat bajo condiciones normales de red. |
| RNF-03 | Rendimiento | El script de medición de tiempos de respuesta no debe interferir de forma significativa con el rendimiento del clúster (mediciones no bloqueantes). |
| RNF-04 | Portabilidad | Toda la infraestructura (Oracle Master, Oracle Slave, GoldenGate, dashboard, herramienta de simulación de red) debe definirse como **Infraestructura como Código** en un único `docker-compose.yml`, reproducible en cualquier host compatible con Docker. |
| RNF-05 | Escalabilidad | El esquema complejo y la topología deben permitir, a futuro, incorporar nodos adicionales o pruebas de volumen sin rediseño estructural del `docker-compose`. |
| RNF-06 | Usabilidad | El dashboard debe ofrecer visibilidad clara del estado del clúster, del perfil de red activo y de los tiempos de respuesta obtenidos, siguiendo patrones HCI de interfaces adaptativas. |
| RNF-07 | Mantenibilidad | La configuración (compose, esquema, scripts de red y de medición) debe mantenerse versionada en un repositorio Git. |
| RNF-08 | Compatibilidad | El motor relacional debe ser **Oracle Database** (Standard/Enterprise Edition compatible con GoldenGate) y el mecanismo de replicación **Oracle GoldenGate**; el entorno debe ejecutarse sobre Docker Desktop/Docker Engine actualizado. |
| RNF-09 | Recursos mínimos | Dado el consumo de Oracle Database + GoldenGate, cada equipo de desarrollo/pruebas debe contar con mínimo **16 GB RAM y procesador de 4 núcleos** (Oracle es sensiblemente más pesado que PostgreSQL). |
| RNF-10 | Observabilidad | El sistema debe exponer métricas en tiempo real (lag de GoldenGate, tiempos de respuesta por perfil de red, estado de nodos) consumibles por el dashboard. |
| RNF-11 | Reproducibilidad experimental | Cada perfil de red simulado debe ejecutarse bajo condiciones controladas y documentadas (parámetros exactos de latencia/pérdida aplicados) para permitir su repetición. |

---

## 4. Requerimientos de Seguridad (RS)

| ID | Requerimiento |
|----|----------------|
| RS-01 | El tráfico de replicación GoldenGate entre el nodo Master y el Slave debe estar **aislado dentro de una red virtual Docker privada**, sin exposición directa a redes públicas. |
| RS-02 | Las **credenciales de Oracle** (usuario de replicación de GoldenGate, `SYS`/`SYSTEM`) no deben quedar hardcodeadas en `docker-compose.yml`; deben gestionarse mediante variables de entorno seguras o **Docker Secrets**. |
| RS-03 | El acceso al dashboard de administración debe requerir **autenticación** (usuario/rol), dado que expone información sensible de infraestructura (IPs, estado de nodos, logs, tiempos de respuesta). |
| RS-04 | Debe existir **control de acceso basado en roles (RBAC)** para diferenciar entre visualización (solo lectura) y operaciones críticas (forzar conmutación, cambiar perfil de red simulado). |
| RS-05 | Los volúmenes de persistencia de Oracle deben protegerse contra acceso no autorizado a nivel de sistema de archivos del host. |
| RS-06 | Los procesos de GoldenGate (trail files, checkpoints) deben preservar la integridad de los datos durante la conmutación, evitando aplicar transacciones duplicadas o incompletas en el Slave. |
| RS-07 | Todo evento de conmutación, cambio de perfil de red y acceso administrativo debe quedar **registrado en logs de auditoría** con marca temporal. |
| RS-08 | Se recomienda **cifrado TLS/SSL** en las conexiones de replicación y en el acceso al dashboard si el entorno se expone más allá de la red aislada de pruebas. |
| RS-09 | Debe definirse una política de **respaldo (backup)** independiente de la replicación GoldenGate, dado que esta no protege contra errores lógicos o borrados accidentales que se propagan al Slave. |

---

## 5. Herramientas y Tecnologías

### 5.1 Núcleo de infraestructura
- **Docker Desktop / Docker Engine** – plataforma de contenerización.
- **Docker Compose** – definición declarativa del clúster (Master, Slave, GoldenGate, dashboard, redes y volúmenes) en un solo archivo.
- **Oracle Database** (imagen oficial `container-registry.oracle.com/database/enterprise` o `.../standard`, ya que GoldenGate requiere una edición compatible; Oracle XE tiene soporte limitado y debe validarse antes de decidir la imagen final).
- **Oracle GoldenGate** (imagen `container-registry.oracle.com/goldengate/goldengate` – Microservices Edition o Classic) para la replicación Master-Slave.
- **Oracle SQL Developer / SQLcl** – administración y verificación visual del esquema complejo en ambos nodos.

### 5.2 Simulación de red
- **Linux `tc` + `netem`** (dentro de los contenedores o en el host) – para inyectar latencia, jitter, pérdida de paquetes y limitar ancho de banda en la red Docker que conecta Master y Slave.
- **Pumba** o **Toxiproxy** – herramientas de "chaos engineering" para Docker que facilitan definir perfiles de red reproducibles (alternativa/complemento a `tc/netem` manual).
- Definición de **perfiles de red** como configuración versionada (ej. `network-profiles/lan.json`, `wan-latency.json`, `packet-loss.json`).

### 5.3 Script de medición de tiempos de respuesta
- **Python** (con `oracledb`/`cx_Oracle`) o **Bash** con `sqlplus`, cronometrando cada operación (`time`/`timeit`) contra el esquema complejo.
- Salida en **CSV** o tabla Oracle de resultados (`response_time_results`), con columnas: perfil de red, operación, tiempo Master (ms), tiempo hasta visibilidad en Slave (ms), timestamp.
- Librerías de análisis (**pandas**, hoja de cálculo, o `matplotlib`) para el resumen estadístico posterior.

### 5.4 Desarrollo y control de versiones
- **Visual Studio Code** – editor para scripts de automatización (bash/Python), definición del esquema y archivos de configuración.
- **GitHub** – control de versiones del IaC, scripts de conmutación/monitoreo, perfiles de red y script de tiempos de respuesta.

### 5.5 Documentación académica
- **Overleaf / LaTeX** – redacción del artículo académico (formato IEEE/APA).
- **Zotero o Mendeley** – gestor bibliográfico para la RSL.
- **Scopus, ScienceDirect, Springer** – bases científicas usadas en la revisión sistemática (ya ejecutada bajo PRISMA).

### 5.6 Dashboard HCI (no explícitas en el proyecto original, pero necesarias para cumplir RF-10 a RF-16)
- **Backend/API:** Node.js (Express/Fastify) o Python (FastAPI) para exponer métricas del clúster (lag de GoldenGate, tiempos de respuesta, estado de nodos) leyendo las vistas/checkpoints de GoldenGate y la tabla de resultados.
- **Frontend:** React + una librería de gráficos (Recharts/Chart.js) para el panel de tiempos de respuesta y las tablas dinámicas del mockup.
- **Alertas:** WebSockets o polling corto para reflejar en el dashboard, casi en tiempo real, el perfil de red activo y el estado de la conmutación.
- **Contenedor adicional:** un contenedor Docker propio para el servicio de dashboard, conectado a la misma red Docker aislada (respetando RS-01).

---

## 6. Metodología / Proceso a seguir

### Fase A — Ya completada (según documentos previos)
1. **RSL bajo PRISMA:** Identificación (666 registros) → Cribado (440) → Elegibilidad (38) → Inclusión (4 estudios finales) en Scopus, ScienceDirect y Springer (2021–2026).
2. **Plan de investigación:** alcance, cronograma (Gantt), entregables y recursos definidos.
3. **Formulación de la arquitectura y del mockup HCI** (Figuras 1 y 2 del avance).

### Fase B — Diseño e implementación técnica del prototipo (etapa actual)
1. **Preparar el entorno base**
   - Instalar Docker Desktop/Engine y Docker Compose.
   - Validar recursos mínimos (RNF-09) para correr Oracle + GoldenGate en contenedores.
2. **Definir el `docker-compose.yml` del prototipo**
   - Servicio `oracle-master` y servicio `oracle-slave` (imagen Oracle compatible con GoldenGate).
   - Servicio(s) `goldengate-master` / `goldengate-slave` (Extract/Pump en Master, Replicat en Slave).
   - Red Docker dedicada para el tráfico de replicación (RF-05, RS-01), sobre la que luego se aplicarán los perfiles de red simulados.
   - Volúmenes persistentes por nodo (RF-04).
3. **Diseñar y desplegar el esquema complejo**
   - Modelar 6-8 tablas relacionadas (con FKs, índices, restricciones) representativas de un dominio real (ej. ventas, inventario, usuarios).
   - Aplicar el mismo DDL en Master y Slave; configurar GoldenGate para capturar y replicar los cambios de todas las tablas del esquema (RF-03).
4. **Configurar la replicación GoldenGate**
   - Crear el usuario de replicación con credenciales gestionadas de forma segura (RS-02).
   - Configurar Extract, Data Pump y Replicat; validar el flujo Master→Slave con datos de prueba.
5. **Implementar el monitoreo y el script de conmutación**
   - Script que consulte el estado de GoldenGate (`INFO EXTRACT`, `INFO REPLICAT`) y el lag de replicación (RF-06).
   - Script de conmutación (switchover) ante caída simulada del Master (RF-07 a RF-09).
6. **Construir el entorno de simulación de red**
   - Definir perfiles de red (LAN ideal, WAN alta latencia, ancho de banda limitado, pérdida de paquetes) usando `tc/netem` o Pumba/Toxiproxy sobre la red Docker de replicación (RF-17).
   - Documentar los parámetros exactos de cada perfil para garantizar reproducibilidad (RNF-11).
7. **Desarrollar el script de medición de tiempos de respuesta**
   - Automatizar la ejecución de operaciones de lectura/escritura sobre el esquema complejo para cada perfil de red.
   - Medir y registrar el tiempo de respuesta en Master y el tiempo de propagación hasta el Slave (RF-18, RF-19).
8. **Construir el dashboard HCI**
   - Backend que consulte métricas de GoldenGate y la tabla/archivo de tiempos de respuesta.
   - Frontend con las vistas descritas (Estado Global, Configuración de Replicación, Consola de Incidentes, Simulación de Red).
   - Implementar autenticación básica y control de acceso (RS-03, RS-04).
9. **Presentar el prototipo**
   - Demostrar: compose funcionando, esquema complejo replicado, cambio entre perfiles de red y resultados iniciales del script de tiempos de respuesta.
   - Dejar explícitamente documentado que las pruebas de **volumen/carga** se realizarán en una fase posterior (RF-20).

### Fase C — Pruebas de volumen (trabajo futuro, fuera del alcance de este prototipo)
- Diseño de pruebas de carga masiva sobre el esquema complejo.
- Análisis de comportamiento de GoldenGate y de los tiempos de respuesta bajo alto volumen transaccional, combinando los perfiles de red ya definidos en la Fase B.

### Fase D — Cierre
- Análisis estadístico de los tiempos de respuesta por perfil de red (promedio, desviación, mínimo/máximo).
- Redacción del informe final (resultados, discusión, conclusiones y bibliografía en Overleaf/LaTeX).
- Entrega y exposición oral ante el docente.

---

## 7. Próximos pasos inmediatos (después de este documento)

1. **Validar** esta lista de requerimientos con tu equipo (David, Andrea, Erick) y, si aplica, con el docente, confirmando el cambio de PostgreSQL a Oracle+GoldenGate y el nuevo enfoque experimental (red simulada + tiempos de respuesta, en vez de volumen).
2. **Crear/actualizar la estructura del repositorio** (carpetas: `docker/`, `schema/`, `goldengate/`, `network-profiles/`, `scripts/response-time/`, `dashboard/`, `docs/`, `results/`).
3. **Escribir el `docker-compose.yml` del prototipo** con Master, Slave, GoldenGate, red aislada y volúmenes (RF-01 a RF-05).
4. **Modelar y desplegar el esquema complejo** en ambos nodos, y validar manualmente la replicación (insertar en Master, confirmar que llega al Slave vía GoldenGate).
5. **Definir los perfiles de red simulados** y probarlos manualmente sobre la red Docker de replicación.
6. **Desarrollar el script de tiempos de respuesta** y ejecutarlo contra al menos 2-3 perfiles de red distintos para validar que produce resultados coherentes.
7. **Construir el dashboard** (backend de métricas primero, luego frontend con las vistas definidas).
8. **Preparar la presentación del prototipo**, dejando claro que el volumen se evaluará en una fase posterior.

---

*Documento adaptado el 01/jul/2026 a partir del análisis del "Plan de investigación" (01/jun/2026) y el "Avance del Trabajo de Investigación" (21/jun/2026), ajustando la arquitectura de PostgreSQL/streaming replication hacia Oracle Database + Oracle GoldenGate (Master-Slave), esquema complejo, simulación de redes y medición de tiempos de respuesta para la entrega de un prototipo.*
