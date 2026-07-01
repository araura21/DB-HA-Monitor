import { useEffect, useState } from "react";
import GlobalStatus from "./pages/GlobalStatus.jsx";
import ReplicationConfig from "./pages/ReplicationConfig.jsx";
import IncidentConsole from "./pages/IncidentConsole.jsx";
import NetworkSimulation from "./pages/NetworkSimulation.jsx";
import { login, logout, isAuthenticated } from "./api/client.js";

const TABS = [
  { id: "global", label: "Global Status" },
  { id: "replication", label: "Replication Monitor" },
  { id: "logs", label: "Logs" },
  { id: "network", label: "Network Simulation" },
];

function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      await login(username, password);
      onLogin();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={handleSubmit}>
        <h2>HA Monitor</h2>
        <p className="muted">Oracle Master-Slave + GoldenGate</p>
        <label>Usuario</label>
        <input value={username} onChange={(e) => setUsername(e.target.value)} />
        <label>Contraseña</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="error-text">{error}</p>}
        <button type="submit">Ingresar</button>
      </form>
    </div>
  );
}

export default function App() {
  const [authenticated, setAuthenticated] = useState(isAuthenticated());
  const [activeTab, setActiveTab] = useState("global");
  const [alertMessage, setAlertMessage] = useState(null);

  useEffect(() => {
    if (!alertMessage) return;
    const id = setTimeout(() => setAlertMessage(null), 8000);
    return () => clearTimeout(id);
  }, [alertMessage]);

  if (!authenticated) {
    return <LoginScreen onLogin={() => setAuthenticated(true)} />;
  }

  return (
    <div className="app-shell">
      {alertMessage && (
        <div className="failover-banner">
          Failover validation test log: {alertMessage}
        </div>
      )}
      <header className="app-header">
        <h1>HA Monitor - Oracle Master-Slave / GoldenGate</h1>
        <div className="session-info">
          <span>admin</span>
          <button
            onClick={() => {
              logout();
              setAuthenticated(false);
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </header>

      <nav className="tabs">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={activeTab === tab.id ? "active" : ""}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="app-main">
        {activeTab === "global" && <GlobalStatus onFailoverAlert={setAlertMessage} />}
        {activeTab === "replication" && <ReplicationConfig />}
        {activeTab === "logs" && <IncidentConsole />}
        {activeTab === "network" && <NetworkSimulation />}
      </main>
    </div>
  );
}
