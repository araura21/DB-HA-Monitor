export default function StatusBadge({ status }) {
  const ok = ["ACTIVE", "SYNCED", "RUNNING"].includes(status);
  const warning = ["SYNCING"].includes(status);
  const color = ok ? "#1db954" : warning ? "#f5a623" : "#e5484d";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "2px 10px",
        borderRadius: 12,
        fontSize: 12,
        fontWeight: 600,
        color: "#fff",
        background: color,
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#fff" }} />
      {status}
    </span>
  );
}
