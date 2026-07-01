import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from "recharts";
import InstanceTable from "../components/InstanceTable.jsx";
import { getInstances, getResponseTimeSeries } from "../api/client.js";

const RANGE_OPTIONS = [
  { label: "5m", minutes: 5 },
  { label: "1h", minutes: 60 },
  { label: "16h", minutes: 960 },
];

// RF-10: Panel Global de Estado - indicadores por nodo + gráfico de tiempos de respuesta
export default function GlobalStatus({ onFailoverAlert }) {
  const [instances, setInstances] = useState([]);
  const [series, setSeries] = useState([]);
  const [rangeMinutes, setRangeMinutes] = useState(60);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      try {
        const [inst, resp] = await Promise.all([getInstances(), getResponseTimeSeries(rangeMinutes)]);
        if (cancelled) return;
        setInstances(inst);
        setSeries(
          resp.map((p) => ({
            time: new Date(p.timestamp).toLocaleTimeString(),
            Master: p.masterMs,
            Slave: p.slaveVisibilityMs,
          }))
        );
        const down = inst.find((i) => i.status === "DOWN");
        if (down) onFailoverAlert?.(`Nodo caído detectado: ${down.instanceId}`);
        setError(null);
      } catch (err) {
        setError(err.message);
      }
    }

    refresh();
    const id = setInterval(refresh, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [rangeMinutes, onFailoverAlert]);

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <h3>Tiempos de respuesta (Master vs. visibilidad en Slave)</h3>
          <div className="range-selector">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                className={rangeMinutes === opt.minutes ? "active" : ""}
                onClick={() => setRangeMinutes(opt.minutes)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="error-text">{error}</p>}
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={series}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="time" tick={{ fontSize: 11 }} />
            <YAxis unit="ms" />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="Master" stroke="#4f8cff" dot={false} />
            <Line type="monotone" dataKey="Slave" stroke="#f5a623" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <InstanceTable instances={instances} />
    </div>
  );
}
