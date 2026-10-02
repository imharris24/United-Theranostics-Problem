import "dotenv/config";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import mongoSanitize from "express-mongo-sanitize";
import helmet from "helmet";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { connectDB } from "./db.js";
import { authenticate } from "./middleware/auth.js";
import { attachRequestId, errorHandler, notFoundHandler } from "./middleware/error.js";
import { authLimiter, loginLimiter } from "./middleware/rateLimit.js";
import authRoutes from "./routes/auth.routes.js";
import availabilityRoutes from "./routes/availability.routes.js";
import kpassRoutes from "./routes/kpass.routes.js";
import scheduleRoutes from "./routes/schedule.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import auditRoutes from "./routes/audit.routes.js";
import { sendData } from "./utils/response.js";

function readVersion() {
  try {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8")
    );
    return pkg.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

const DB_STATES = ["disconnected", "connected", "connecting", "disconnecting"];
const APP_VERSION = readVersion();

const app = express();

app.disable("x-powered-by");
app.use(attachRequestId);
app.use(helmet());
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(mongoSanitize());

app.get("/api/health", (_req, res) => {
  sendData(res, {
    status: "ok",
    db: DB_STATES[mongoose.connection.readyState] ?? "disconnected",
    env: env.nodeEnv,
    version: APP_VERSION,
    uptime: process.uptime(),
  });
});

app.use("/api/auth/login", loginLimiter);
app.use("/api/auth", authLimiter);
app.use("/api/auth", authRoutes);

app.use("/api", authenticate);

app.use("/api/availability", availabilityRoutes);
app.use("/api/kpasses", kpassRoutes);
app.use("/api/schedules", scheduleRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/audit", auditRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const isMain =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isMain) {
  app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port}`);
    connectDB(env.mongodbUri);
  });
}

export default app;
