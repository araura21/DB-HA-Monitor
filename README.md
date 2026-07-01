# DB-HA-Monitor
Sistema de monitoreo y supervisión de bases de datos con alta disponibilidad.

## 1. Contexto y objetivo de la aplicación

El proyecto exige construir un **prototipo funcional** de arquitectura de base de datos relacional distribuida, contenerizada y de alta disponibilidad (HA), definido íntegramente mediante un **`docker-compose.yml`**. La arquitectura consta de una **base de datos principal Oracle en esquema Master-Slave**, con **replicación mediante Oracle GoldenGate** entre ambos nodos. Tanto el nodo maestro como el nodo réplica deben alojar un **esquema de datos complejo** (múltiples tablas relacionadas, claves foráneas, índices y restricciones), de forma que la replicación se valide sobre una estructura realista y no sobre una tabla trivial.

En esta etapa **no se evalúa volumen ni carga masiva de datos** (esa prueba se realizará en una fase posterior). En su lugar, el foco experimental del prototipo es **simular distintas condiciones de red** (latencia, ancho de banda limitado, pérdida de paquetes, jitter) entre el nodo maestro y el nodo réplica, y usar un **script de medición** que capture los **tiempos de respuesta** de las operaciones de lectura/escritura y del proceso de replicación bajo cada escenario de red simulado.

El entregable de esta fase es el **prototipo**: el `docker-compose` funcionando, el esquema complejo replicado por GoldenGate, los escenarios de red simulados y el script de tiempos de respuesta con sus resultados iniciales.

---