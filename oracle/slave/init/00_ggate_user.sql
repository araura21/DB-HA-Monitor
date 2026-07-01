-- Usuario de replicación para Oracle GoldenGate (RF-02, RS-02)
-- Las credenciales se gestionan vía variables de entorno (OGG_ADMIN_PWD en docker-compose.yml),
-- este script solo crea el usuario; la contraseña real debe rotarse fuera del control de versiones.

ALTER SESSION SET CONTAINER = FREEPDB1;

ALTER SYSTEM SET ENABLE_GOLDENGATE_REPLICATION = TRUE SCOPE = BOTH;

CREATE USER ggadmin IDENTIFIED BY "OggAdmin123"
  DEFAULT TABLESPACE users
  QUOTA UNLIMITED ON users;

GRANT CONNECT, RESOURCE TO ggadmin;
GRANT DBA TO ggadmin;
EXEC DBMS_GOLDENGATE_AUTH.GRANT_ADMIN_PRIVILEGE('GGADMIN');
