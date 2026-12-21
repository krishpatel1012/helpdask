import * as Sentry from "@sentry/bun";
import { join } from "node:path";
import express, { type ErrorRequestHandler } from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth";
import { blockAuthEndpoints } from "./middleware/block-auth-endpoints";
import { requireTrustedOrigin } from "./middleware/require-trusted-origin";
import { securityHeaders } from "./middleware/security-headers";
import { dashboardRouter } from "./modules/dashboard";
import { healthRouter } from "./routes/health";
import { inboundEmailRouter } from "./modules/inbound-email";
import { meRouter } from "./routes/me";
import { notificationsRouter } from "./modules/notifications";
import { photosRouter } from "./modules/photos";
import { ticketsRouter } from "./modules/tickets";
import { usersRouter } from "./modules/users";

export const app = express();
// Don't tell visitors which framework runs the server.
app.disable("x-powered-by");
app.use(securityHeaders);

// Better Auth endpoints that would skip the app's rules (impersonation, hard delete, ...).
app.use("/api/auth", blockAuthEndpoints);
// Better Auth must be mounted BEFORE express.json(): it reads the raw body itself.
app.all("/api/auth/*splat", toNodeHandler(auth));

// Called by the email service, not the browser. Checks its secret and parses
// JSON itself (bigger size limit), so it is also mounted before express.json().
app.use("/api/webhooks/inbound-email", inboundEmailRouter);

// After the webhook (called by the email service, not a browser): the app's own routes
// accept writes only from the client's origin.
app.use("/api", requireTrustedOrigin);
app.use(express.json());

app.use("/api/health", healthRouter);
app.use("/api/me", meRouter);
app.use("/api/users", usersRouter);
app.use("/api/tickets", ticketsRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/photos", photosRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// In production (Railway) this server also serves the built client, so the app and the API
// share one origin as in development. In development Vite serves the client instead.
if (process.env.NODE_ENV === "production") {
  const clientDist = join(import.meta.dir, "..", "..", "client", "dist");
  app.use(
    express.static(clientDist, {
      index: false,
      setHeaders: (res, filePath) => {
        // Vite puts a content hash in every file name under assets/, so they never change.
        if (filePath.includes(join("dist", "assets"))) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    }),
  );
  // Every other path is a client route (e.g. /tickets/12 after a reload): send the app.
  app.get("/{*splat}", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(join(clientDist, "index.html"));
  });
}

// Express 5 passes errors from async handlers here automatically.
const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // Errors from express.json(): the client sent a bad body, not a server fault.
  if (err.type === "entity.parse.failed") {
    res.status(400).json({ error: "Invalid JSON" });
    return;
  }
  if (err.type === "entity.too.large") {
    res.status(413).json({ error: "Request body too large" });
    return;
  }
  // Reported here rather than by Sentry's Express integration, which needs Bun 1.4.6+.
  Sentry.captureException(err);
  console.error(err);
  res.status(err.status ?? 500).json({ error: "Internal server error" });
};
app.use(errorHandler);
