// Cliente Oracle en modo "real": lee las m√©tricas directamente de las bases
// (RF-06, RF-10, RF-11) cuando MOCK_MODE=false. Usa node-oracledb en modo thin,
// no requiere el Oracle Instant Client instalado en el host/contenedor.

import oracledb from "oracledb";

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

const masterConfig = {
  user: process.env.APP_USER || "app_schema",
  password: process.env.APP_USER_PASSWORD || "AppSchema123",
  connectString: process.env.ORACLE_MASTER_CONNECT || "localhost:1521/FREEPDB1",
};

const slaveConfig = {
  user: process.env.APP_USER || "app_schema",
  password: process.env.APP_USER_PASSWORD || "AppSchema123",
  connectString: process.env.ORACLE_SLAVE_CONNECT || "localhost:1522/FREEPDB1",
};

async function withConnection(config, fn) {
  const connection = await oracledb.getConnection(config);
  try {
    return await fn(connection);
  } finally {
    await connection.close();
  }
}

// Compartir solo lecturas simult·neas del mismo proceso. Una consulta lenta
// no debe bloquear el siguiente ciclo de sondeo del panel (cada 3 segundos).
const pending = new Map();
const MAX_JOIN_MS = 1000;

function shareRead(key, read) {
  const now = performance.now();
  const current = pending.get(key);
  if (current && now - current.started < MAX_JOIN_MS) return current.promise;

  const promise = read().finally(() => {
    if (pending.get(key)?.promise === promise) pending.delete(key);
  });
  pending.set(key, { started: now, promise });
  return promise;
}

export function getInstancesFromDb() {
  return shareRead("instances", readInstances);
}

async function readInstances() {
  const [masterOk, slaveOk] = await Promise.all([
    withConnection(masterConfig, (c) => c.execute("SELECT 1 FROM dual")).then(() => true).catch(() => false),
    withConnection(slaveConfig, (c) => c.execute("SELECT 1 FROM dual")).then(() => true).catch(() => false),
  ]);
  return [
    { instanceId: "oracle-master", type: "Master", ip: masterConfig.connectString, replicationLag: 0, status: masterOk ? "ACTIVE" : "DOWN" },
    { instanceId: "oracle-slave", type: "Slave", ip: slaveConfig.connectString, replicationLag: null, status: slaveOk ? "SYNCED" : "DOWN" },
  ];
}

export async function getResponseTimeSeriesFromDb(networkProfile, limit = 30) {
  const read = () => readSeries(networkProfile, limit);
  if (typeof networkProfile !== "string" || !Number.isInteger(limit)) return read();
  return shareRead(JSON.stringify([networkProfile, limit]), read);
}

async function readSeries(networkProfile, limit) {
  return withConnection(masterConfig, async (connection) => {
    const result = await connection.execute(
      `SELECT * FROM (
         SELECT recorded_at, master_time_ms, slave_visibility_ms
         FROM response_time_results
         WHERE network_profile = :profile
         ORDER BY recorded_at DESC
       ) WHERE ROWNUM <= :limit`,
      { profile: networkProfile, limit }
    );
    return result.rows.reverse().map((row) => ({
      timestamp: row.RECORDED_AT,
      masterMs: row.MASTER_TIME_MS,
      slaveVisibilityMs: row.SLAVE_VISIBILITY_MS,
    }));
  });
}
