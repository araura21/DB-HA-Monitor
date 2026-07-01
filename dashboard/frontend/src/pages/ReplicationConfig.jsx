import { useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { getReplicationStatus } from "../api/client.js";

// RF-11: tabla de lag por proceso GoldenGate (Extract/Pump/Replicat) + modo de sincronía
export default function ReplicationConfig() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);

  async function refresh() {
    try {
      setStatus(await getReplicationStatus());
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 3000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="card">
      <div className="card-header">
        <h3>Procesos de replicación GoldenGate</h3>
        <span className="pill">Modo: {status?.syncMode || "..."}</span>
      </div>
      {error && <p className="error-text">{error}</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Proceso</th>
            <th>Nodo</th>
            <th>Lag</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {status?.processes.map((p) => (
            <tr key={p.name}>
              <td>{p.name}</td>
              <td>{p.node}</td>
              <td>{p.lagMs} ms</td>
              <td><StatusBadge status={p.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
