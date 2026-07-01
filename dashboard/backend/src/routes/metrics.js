import { Router } from "express";
import { requireAuth, requireOperator } from "./auth.js";
import * as mock from "../mock/data.js";
import * as oracleClient from "../services/oracleClient.js";

const router = Router();
const MOCK_MODE = (process.env.MOCK_MODE || "true") === "true";

// RF-13: tabla de instancias (Instance ID, Type, IP, Lag, Status)
router.get("/instances", requireAuth, async (req, res) => {
  try {
    const instances = MOCK_MODE ? mock.getInstances() : await oracleClient.getInstancesFromDb();
    res.json(instances);
  } catch (err) {
    res.status(502).json({ error: "No se pudo consultar el estado de las instancias", detail: err.message });
  }
});

// RF-11: lag de GoldenGate por proceso (Extract/Pump/Replicat) + modo de sincronía
router.get("/replication", requireAuth, (req, res) => {
  res.json(mock.getReplicationStatus());
});

// RF-10: serie de tiempo de tiempos de respuesta (panel global)
router.get("/response-time", requireAuth, async (req, res) => {
  const rangeMinutes = Number(req.query.rangeMinutes || 60);
  const profile = req.query.profile || "lan";
  try {
    const series = MOCK_MODE
      ? mock.getResponseTimeSeries(rangeMinutes)
      : await oracleClient.getResponseTimeSeriesFromDb(profile);
    res.json(series);
  } catch (err) {
    res.status(502).json({ error: "No se pudo consultar response_time_results", detail: err.message });
  }
});

// RF-17 / RF-11: perfiles de red disponibles y activo
router.get("/network-profiles", requireAuth, (req, res) => {
  res.json(mock.getNetworkProfiles());
});

// Activar un perfil de red (operación crítica -> requiere rol operator, RS-04)
router.post("/network-profiles/:name/activate", requireAuth, requireOperator, (req, res) => {
  try {
    const active = mock.setActiveProfile(req.params.name);
    res.json({ active });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// RF-12: consola histórica de incidentes
router.get("/incidents", requireAuth, (req, res) => {
  res.json(mock.getIncidents());
});

// Forzar conmutación (failover manual) - operación crítica RS-04
router.post("/failover", requireAuth, requireOperator, (req, res) => {
  const incident = mock.addIncident("CRITICAL", "Failover manual disparado desde el dashboard");
  res.json({ triggered: true, incident });
});

export default router;
