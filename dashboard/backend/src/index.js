import express from "express";
import cors from "cors";
import authRouter from "./routes/auth.js";
import metricsRouter from "./routes/metrics.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok", mockMode: (process.env.MOCK_MODE || "true") === "true" }));
app.use("/api/auth", authRouter);
app.use("/api/metrics", metricsRouter);

app.listen(PORT, () => {
  console.log(`Dashboard backend escuchando en puerto ${PORT} (MOCK_MODE=${process.env.MOCK_MODE || "true"})`);
});
