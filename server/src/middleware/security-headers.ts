import type { RequestHandler } from "express";

// Headers that stop other sites from framing the app (clickjacking) and browsers from
// guessing a response's type. Set by hand rather than with helmet: its default
// Content-Security-Policy would also block the client's Sentry requests.
export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  next();
};
