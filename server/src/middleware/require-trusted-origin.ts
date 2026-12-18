import type { RequestHandler } from "express";
import { trustedOrigins } from "../lib/auth";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// The app's own origin in production (the server also serves the client there).
const allowedOrigins = new Set(trustedOrigins);
if (process.env.BETTER_AUTH_URL) allowedOrigins.add(new URL(process.env.BETTER_AUTH_URL).origin);

// Refuses writes that a browser sends from another site (CSRF). Better Auth checks this for
// /api/auth itself; this covers the app's own routes. Requests without an Origin header
// (scripts, server-to-server) carry no browser cookie risk and pass, as with Better Auth.
export const requireTrustedOrigin: RequestHandler = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  const origin = req.get("origin");
  const crossSite = req.get("sec-fetch-site") === "cross-site";
  if ((origin !== undefined && !allowedOrigins.has(origin)) || crossSite) {
    res.status(403).json({ error: "Request from an untrusted origin." });
    return;
  }
  next();
};
