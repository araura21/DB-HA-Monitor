// Datos simulados para permitir demostrar el dashboard sin necesidad de tener
// Oracle Database + GoldenGate levantados (MOCK_MODE=true en docker-compose.yml).

// Debe reflejar los archivos en network-profiles/*.json
const NETWORK_PROFILES = [
  { name: "lan", description: "Red local ideal, sin degradación", delayMs: 0, jitterMs: 0, lossPercent: 0, rateKbit: null },
  { name: "wan-high-latency", description: "Enlace WAN con latencia alta y jitter", delayMs: 150, jitterMs: 20, lossPercent: 0, rateKbit: null },
  { name: "limited-bandwidth", description: "Ancho de banda restringido (sucursal remota)", delayMs: 40, jitterMs: 5, lossPercent: 0, rateKbit: 512 },
  { name: "packet-loss", description: "Red inestable con pérdida de paquetes", delayMs: 60, jitterMs: 15, lossPercent: 5, rateKbit: null },
];

let activeProfile = "lan";
const incidents = [
  { id: 1, type: "INFO", message: "Cluster iniciado en modo LAN", timestamp: new Date(Date.now() - 3600_000).toISOString() },
  { id: 2, type: "WARNING", message: "Perfil de red cambiado a wan-high-latency", timestamp: new Date(Date.now() - 1800_000).toISOString() },
];

function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

function profileBaseLatency(profile) {
  switch (profile) {
    case "wan-high-latency":
      return 150;
    case "limited-bandwidth":
      return 40;
    case "packet-loss":
      return 60;
    default:
      return 2;
  }
}

export function getInstances() {
  const baseLag = profileBaseLatency(activeProfile);
  return [
    {
      instanceId: "oracle-master",
      type: "Master",
      ip: "172.20.0.10",
      replicationLag: 0,
      status: "ACTIVE",
    },
    {
      instanceId: "oracle-slave",
      type: "Slave",
      ip: "172.20.0.11",
      replicationLag: Math.round(randomBetween(baseLag * 0.8, baseLag * 1.3)),
      status: baseLag > 100 ? "SYNCING" : "SYNCED",
    },
  ];
}

export function getReplicationStatus() {
  const baseLag = profileBaseLatency(activeProfile);
  return {
    activeProfile,
    processes: [
      { name: "eext (Extract)", node: "goldengate-master", status: "RUNNING", lagMs: Math.round(randomBetween(1, 5)) },
      { name: "epump (Data Pump)", node: "goldengate-master", status: "RUNNING", lagMs: Math.round(randomBetween(baseLag * 0.5, baseLag)) },
      { name: "erep (Replicat)", node: "goldengate-slave", status: "RUNNING", lagMs: Math.round(randomBetween(baseLag * 0.8, baseLag * 1.2)) },
    ],
    syncMode: "asynchronous-logical (GoldenGate)",
  };
}

export function getResponseTimeSeries(rangeMinutes = 60, points = 30) {
  const baseLatency = profileBaseLatency(activeProfile);
  const now = Date.now();
  const stepMs = (rangeMinutes * 60_000) / points;
  return Array.from({ length: points }, (_, i) => {
    const t = new Date(now - (points - i) * stepMs);
    return {
      timestamp: t.toISOString(),
      masterMs: Number(randomBetween(2, 8).toFixed(2)),
      slaveVisibilityMs: Number(randomBetween(baseLatency * 0.7, baseLatency * 1.3).toFixed(2)),
    };
  });
}

export function getNetworkProfiles() {
  return NETWORK_PROFILES.map((profile) => ({
    ...profile,
    active: profile.name === activeProfile,
  }));
}

export function setActiveProfile(name) {
  if (!NETWORK_PROFILES.some((p) => p.name === name)) {
    throw new Error(`Perfil de red desconocido: ${name}`);
  }
  activeProfile = name;
  incidents.unshift({
    id: incidents.length + 1,
    type: "WARNING",
    message: `Perfil de red cambiado a ${name}`,
    timestamp: new Date().toISOString(),
  });
  return activeProfile;
}

export function getIncidents() {
  return incidents;
}

export function addIncident(type, message) {
  const incident = { id: incidents.length + 1, type, message, timestamp: new Date().toISOString() };
  incidents.unshift(incident);
  return incident;
}
