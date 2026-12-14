import express, { type ErrorRequestHandler } from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth";
import { healthRouter } from "./routes/health";
import { meRouter } from "./routes/me";
import { usersRouter } from "./modules/users";

export const app = express();

// Better Auth must be mounted BEFORE express.json(): it reads the raw body itself.
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

app.use("/api/health", healthRouter);
app.use("/api/me", meRouter);
app.use("/api/users", usersRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Express 5 passes errors from async handlers here automatically.
const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(err.status ?? 500).json({ error: "Internal server error" });
};
app.use(errorHandler);
