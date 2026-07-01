import { useMemo, useState } from "react";
import StatusBadge from "./StatusBadge.jsx";

// RF-13: tabla de instancias con columnas Instance ID, Type, IP, Replication Lag, Status + buscador
export default function InstanceTable({ instances }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return instances;
    return instances.filter((i) =>
      [i.instanceId, i.type, i.ip, i.status].join(" ").toLowerCase().includes(term)
    );
  }, [instances, search]);

  return (
    <div className="card">
      <div className="card-header">
        <h3>Instancias del clúster</h3>
        <input
          className="search-input"
          placeholder="Buscar instancia, tipo, IP o estado..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Instance ID</th>
            <th>Type</th>
            <th>IP Address</th>
            <th>Replication Lag</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((i) => (
            <tr key={i.instanceId}>
              <td>{i.instanceId}</td>
              <td>{i.type}</td>
              <td>{i.ip}</td>
              <td>{i.replicationLag != null ? `${i.replicationLag} ms` : "-"}</td>
              <td><StatusBadge status={i.status} /></td>
            </tr>
          ))}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={5} style={{ textAlign: "center", color: "#888" }}>
                Sin resultados
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
