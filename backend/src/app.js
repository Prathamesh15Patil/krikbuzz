import { fileURLToPath } from "node:url";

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

import authRoutes from "./routes/auth.route.js";
app.use("/api/auth", authRoutes);

import matchRoutes from "./routes/match.route.js";
app.use("/api/matches", matchRoutes);

import chatRoutes from "./routes/chat.route.js";
app.use("/api/matches", chatRoutes);

// The built web app, when there is one, so one link serves both
app.use(
  express.static(
    fileURLToPath(new URL("../../frontend/dist", import.meta.url)),
  ),
);

// Without a build here, the root address leads to the web app
app.get("/", (_req, res) => {
  res.redirect("https://krikbuzz.prathameshvibe.xyz/");
});

// Sends every error as JSON instead of an HTML page.
app.use((error, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode =
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error(error);
  }

  return res.status(statusCode).json({
    success: false,
    message:
      statusCode >= 500 && process.env.NODE_ENV === "production"
        ? "Internal server error"
        : error.message,
  });
});

export default app;
