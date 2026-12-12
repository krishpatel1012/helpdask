import type { RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth";

// Blocks requests without a valid session. On success, res.locals.user and
// res.locals.session hold the logged-in user and their session.
export const requireAuth: RequestHandler = async (req, res, next) => {
  const result = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });
  if (!result) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  res.locals.user = result.user;
  res.locals.session = result.session;
  next();
};
