import type { RequestHandler } from "express";
import { Role } from "../lib/permissions";

// Blocks non-admins with 403. Use after requireAuth, which sets res.locals.user.
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.user?.role !== Role.Admin) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  next();
};
