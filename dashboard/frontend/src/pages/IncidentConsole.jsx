import { useEffect, useState } from "react";
import { getIncidents, triggerFailover } from "../api/client.js";

// RF-12: consola histórica de incidentes / log de eventos de failover
export default function IncidentConsole() {
  const [incidents, setIncidents] = useState([]);
  const [error, setError] = useState(null);

  async function refresh() {
    try {
      setIncidents(await getIncidents());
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

  async function handleForceFailover() {
    try {
      await triggerFailover();
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <h3>Consola histórica de incidentes</h3>
        <button className="danger" onClick={handleForceFailover}>
          Forzar failover (demo)
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}
      <ul className="incident-list">
        {incidents.map((i) => (
          <li key={i.id} className={`incident incident-${i.type.toLowerCase()}`}>
            <span className="incident-type">{i.type}</span>
            <span className="incident-message">{i.message}</span>
            <span className="incident-time">{new Date(i.timestamp).toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
