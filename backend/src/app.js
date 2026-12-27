import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import mongoose from "mongoose";

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use(cors());

// Health check required by the API contract
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Health check for Render and uptime monitors. No auth, reads state only.
app.get("/health", (_req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? "ok" : "unavailable",
    dbConnected,
    uptime: process.uptime(),
    timestamp: Date.now(),
  });
});

export default app;
