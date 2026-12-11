import express, { type ErrorRequestHandler } from "express";
import { healthRouter } from "./routes/health";

export const app = express();

// Phase 2: mount the Better Auth handler here, BEFORE express.json():
// app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

app.use("/api/health", healthRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Express 5 passes errors from async handlers here automatically.
const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(err.status ?? 500).json({ error: "Internal server error" });
};
app.use(errorHandler);
