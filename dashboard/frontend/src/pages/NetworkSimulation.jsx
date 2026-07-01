import { useEffect, useState } from "react";
import { getNetworkProfiles, activateNetworkProfile } from "../api/client.js";

// RF-17: simulación de distintos perfiles de red entre Master y Slave
export default function NetworkSimulation() {
  const [profiles, setProfiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function refresh() {
    try {
      setProfiles(await getNetworkProfiles());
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

  async function handleActivate(name) {
    setBusy(true);
    try {
      await activateNetworkProfile(name);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h3>Perfiles de red simulados</h3>
      <p className="muted">
        La degradación real de red se aplica sobre los contenedores <code>network-tools-master</code> /{" "}
        <code>network-tools-slave</code> ejecutando <code>scripts/network-sim/apply_profile.sh &lt;perfil&gt;</code> en
        el host. Activar un perfil aquí solo sincroniza la referencia mostrada en el dashboard y en el script de
        tiempos de respuesta (<code>scripts/response-time/measure_response_time.py --profile &lt;perfil&gt;</code>).
      </p>
      {error && <p className="error-text">{error}</p>}
      <div className="profile-grid">
        {profiles.map((p) => (
          <div key={p.name} className={`profile-card ${p.active ? "profile-active" : ""}`}>
            <h4>{p.name}</h4>
            <p className="muted">{p.description}</p>
            <ul className="profile-specs">
              <li>Delay: {p.delayMs} ms</li>
              <li>Jitter: {p.jitterMs} ms</li>
              <li>Pérdida: {p.lossPercent}%</li>
              <li>Ancho de banda: {p.rateKbit ? `${p.rateKbit} kbit/s` : "sin límite"}</li>
            </ul>
            <button disabled={busy || p.active} onClick={() => handleActivate(p.name)}>
              {p.active ? "Activo" : "Activar"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
