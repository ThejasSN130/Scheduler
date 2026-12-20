import "dotenv/config";
import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import aiRoutes from "./routes/ai.js";
import performanceRoutes from "./routes/performance.js";
import routineRoutes from "./routes/routines.js";
import scheduleRoutes from "./routes/schedule.js";
import whatsappRoutes from "./routes/whatsapp.js";
import { startReminderScheduler } from "./services/reminderScheduler.js";
import { initializeWhatsApp } from "./services/whatsappService.js";

const app = express();
const configuredOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const allowedClientOrigins = new Set([
  ...configuredOrigins,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const allowVercelPreview = configuredOrigins.some((origin) => origin.endsWith(".vercel.app"));
app.use(cors({
  origin(origin, callback) {
    const normalized = origin ? origin.replace(/\/+$/, "") : "";
    const isAllowedVercel = allowVercelPreview && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized);
    if (!origin || allowedClientOrigins.has(normalized) || isAllowedVercel) {
      return callback(null, true);
    }
    return callback(new Error("Client origin is not allowed."));
  },
}));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => res.json({ status: "online", app: "ANA" }));
app.use("/api/ai", aiRoutes);
app.use("/api/schedule", scheduleRoutes);
app.use("/api/routines", routineRoutes);
app.use("/api/performance", performanceRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use((error, _req, res, _next) => {
  console.error(error);
  const status = error.status || (error.name === "ValidationError" || error.name === "CastError" ? 400 : 500);
  res.status(status).json({ error: error.message || "Internal server error." });
});

const port = Number(process.env.PORT) || 4000;
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required. Copy server/.env.example to server/.env and configure it.");
await mongoose.connect(process.env.MONGODB_URI);
console.info("ANA connected to MongoDB.");
startReminderScheduler();
app.listen(port, () => console.info(`ANA API online at http://localhost:${port}`));
void initializeWhatsApp();
