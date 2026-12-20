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
const allowedClientOrigins = new Set([
  process.env.CLIENT_ORIGIN || "http://localhost:5173",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedClientOrigins.has(origin)) return callback(null, true);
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
