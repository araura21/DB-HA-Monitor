# Configuración de Oracle GoldenGate (Master -> Slave)

Los archivos `.prm` de esta carpeta ya están montados en los contenedores
`goldengate-master` y `goldengate-slave` (ver `docker-compose.yml`). El registro de
los procesos en sí (Extract, Data Pump, Replicat) se hace vía **GGSCI**, la consola
interactiva de GoldenGate — no es scriptable con SQL puro, por eso se documenta aquí
como procedimiento manual/paso a paso.

## Requisito previo

Las imágenes de GoldenGate (`container-registry.oracle.com/goldengate/goldengate`)
requieren aceptar la licencia de Oracle e iniciar sesión antes de poder hacer `docker pull`:

```
docker login container-registry.oracle.com
```

## 1. Credential store (en ambos contenedores)

```
docker exec -it goldengate-master ggsci
GGSCI> ADD CREDENTIALSTORE
GGSCI> ALTER CREDENTIALSTORE ADD USER ggadmin@oracle-master:1521/HADB ALIAS ggadmin_master DOMAIN OracleGoldenGate PASSWORD OggAdmin123
```

```
docker exec -it goldengate-slave ggsci
GGSCI> ADD CREDENTIALSTORE
GGSCI> ALTER CREDENTIALSTORE ADD USER ggadmin@oracle-slave:1521/HADB ALIAS ggadmin_slave DOMAIN OracleGoldenGate PASSWORD OggAdmin123
```

## 2. Registrar y arrancar el Extract + Data Pump (goldengate-master)

```
GGSCI> DBLOGIN USERIDALIAS ggadmin_master DOMAIN OracleGoldenGate
GGSCI> ADD SCHEMATRANDATA app_schema
GGSCI> ADD EXTRACT eext, TRANLOG, BEGIN NOW
GGSCI> ADD EXTTRAIL ./dirdat/lt, EXTRACT eext
GGSCI> ADD EXTRACT epump, EXTTRAILSOURCE ./dirdat/lt
GGSCI> ADD RMTTRAIL ./dirdat/rt, EXTRACT epump
GGSCI> START EXTRACT eext
GGSCI> START EXTRACT epump
```

## 3. Registrar y arrancar el Replicat (goldengate-slave)

```
GGSCI> DBLOGIN USERIDALIAS ggadmin_slave DOMAIN OracleGoldenGate
GGSCI> ADD REPLICAT erep, EXTTRAIL ./dirdat/rt
GGSCI> START REPLICAT erep
```

## 4. Verificar el estado / lag (RF-06)

```
GGSCI> INFO EXTRACT eext, DETAIL
GGSCI> INFO EXTRACT epump, DETAIL
GGSCI> INFO REPLICAT erep, DETAIL
```

El script [`scripts/monitoring/check_replication_lag.sh`](../scripts/monitoring/check_replication_lag.sh)
automatiza este último paso y lo deja listo para que el backend del dashboard lo consuma.

## 5. Conmutación / switchover (RF-07)

Ante la caída del Master, ejecutar
[`scripts/failover/switchover.sh`](../scripts/failover/switchover.sh), que detiene
`eext`/`epump` en `goldengate-master`, promueve `oracle-slave` a lectura-escritura y
deja instrucciones para invertir el flujo (Slave -> Master) una vez restaurado el nodo caído.
