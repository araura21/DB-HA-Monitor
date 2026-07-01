// Autenticación básica del dashboard (RS-03) + RBAC simple (RS-04).
// Prototipo: un único usuario admin (lectura+escritura) definido por variables de entorno.
// Para producción real, sustituir por un proveedor de identidad (OIDC/LDAP).

import { Router } from "express";
import jwt from "jsonwebtoken";

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || "prototype-secret-change-me";
const DASHBOARD_USER = process.env.DASHBOARD_USER || "admin";
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD || "admin123";

router.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  if (username !== DASHBOARD_USER || password !== DASHBOARD_PASSWORD) {
    return res.status(401).json({ error: "Credenciales inválidas" });
  }
  const token = jwt.sign({ sub: username, role: "operator" }, JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, role: "operator" });
});

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Token requerido" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Token inválido o expirado" });
  }
}

export function requireOperator(req, res, next) {
  if (req.user?.role !== "operator") {
    return res.status(403).json({ error: "Permisos insuficientes para esta operación (RS-04)" });
  }
  next();
}

export default router;
