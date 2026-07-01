const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

function getToken() {
  return localStorage.getItem("ha_dashboard_token");
}

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Error ${res.status}`);
  }
  return res.json();
}

export async function login(username, password) {
  const data = await request("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
  localStorage.setItem("ha_dashboard_token", data.token);
  return data;
}

export function logout() {
  localStorage.removeItem("ha_dashboard_token");
}

export function isAuthenticated() {
  return Boolean(getToken());
}

export const getInstances = () => request("/api/metrics/instances");
export const getReplicationStatus = () => request("/api/metrics/replication");
export const getResponseTimeSeries = (rangeMinutes = 60) => request(`/api/metrics/response-time?rangeMinutes=${rangeMinutes}`);
export const getNetworkProfiles = () => request("/api/metrics/network-profiles");
export const activateNetworkProfile = (name) => request(`/api/metrics/network-profiles/${name}/activate`, { method: "POST" });
export const getIncidents = () => request("/api/metrics/incidents");
export const triggerFailover = () => request("/api/metrics/failover", { method: "POST" });
